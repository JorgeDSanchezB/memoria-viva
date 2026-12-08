import { z } from 'zod'
import type { EntrevistadorIA, PeticionEntrevista, RespuestaEntrevista } from '../../ports/entrevistador-ia.js'
import { ErrorConfiguracion, ErrorIA } from '../../domain/errors.js'

const respuestaSchema = z.object({
  pregunta: z.string().min(5).max(500),
  cierreSugerido: z.boolean().optional().default(false)
})

export interface OpcionesDeepSeek {
  apiKey: string
  model: string
  baseUrl: string
  timeoutMs: number
  maxTokens: number
  /** Etiqueta del proveedor real; por defecto «deepseek». */
  proveedor?: string
  fetchImpl?: typeof fetch
}

/**
 * Adaptador del puerto EntrevistadorIA para cualquier API compatible con
 * OpenAI (`POST /chat/completions`). Sirve igual para DeepSeek, tokenharbor u
 * otro proveedor: el proveedor se elige con variables de entorno, no con código.
 * Solo envía texto transcripto y el contexto mínimo; nunca audio ni atributos
 * marcados como sensibles.
 */
export class DeepSeekEntrevistador implements EntrevistadorIA {
  readonly proveedor: string
  private readonly opciones: OpcionesDeepSeek

  constructor(opciones: OpcionesDeepSeek) {
    this.opciones = opciones
    this.proveedor = opciones.proveedor ?? 'deepseek'
  }

  async entrevistar(peticion: PeticionEntrevista): Promise<RespuestaEntrevista> {
    if (!this.opciones.apiKey) {
      throw new ErrorConfiguracion(`Falta la clave del proveedor de IA (${this.proveedor}).`)
    }
    const system = [
      'Eres una entrevistadora cálida y respetuosa de una persona mayor.',
      'Haces exactamente una pregunta breve, en castellano neutro, sin infantilizar.',
      'No das consejos médicos ni diagnósticos.',
      'Respondes solo con JSON: {"pregunta": string, "cierreSugerido": boolean}.'
    ].join(' ')
    const user = [
      `Persona: ${peticion.nombrePersona}.`,
      `Etapa: ${peticion.etapaActual}.`,
      `Pregunta sugerida: ${peticion.preguntaSugerida}`,
      peticion.senalesAngustia.length > 0
        ? `Señales de angustia: ${peticion.senalesAngustia.join(', ')}.`
        : 'Sin señales de angustia.',
      'Historial:',
      peticion.historial.map((h) => `${h.rol}: ${h.texto}`).join('\n') || '(sin historial)'
    ].join('\n')

    let respuesta: Response
    try {
      respuesta = await (this.opciones.fetchImpl ?? fetch)(
        `${this.opciones.baseUrl.replace(/\/$/, '')}/chat/completions`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${this.opciones.apiKey}`
          },
          body: JSON.stringify({
            model: this.opciones.model,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user }
            ],
            temperature: 0.7,
            max_tokens: this.opciones.maxTokens
          }),
          signal: AbortSignal.timeout(this.opciones.timeoutMs)
        }
      )
    } catch (error) {
      const esTimeout =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      throw new ErrorIA(
        esTimeout ? 'timeout' : 'red',
        esTimeout
          ? 'El proveedor de IA tardó demasiado en responder.'
          : 'No se pudo contactar con el proveedor de IA.'
      )
    }

    if (respuesta.status === 429) {
      throw new ErrorIA('rate_limit', 'El proveedor de IA ha limitado las peticiones.')
    }
    if (respuesta.status === 401 || respuesta.status === 403) {
      throw new ErrorConfiguracion('La clave del proveedor de IA no es válida.')
    }
    if (respuesta.status >= 500) {
      throw new ErrorIA('servidor', 'El proveedor de IA devuelve un error interno.')
    }
    if (!respuesta.ok) {
      throw new ErrorIA('servidor', `El proveedor de IA respondió ${respuesta.status}.`)
    }

    let crudo: unknown
    try {
      crudo = await respuesta.json()
    } catch {
      throw new ErrorIA('contenido_invalido', 'La respuesta del proveedor no es JSON válido.')
    }
    const contenido = extraerContenido(crudo)
    const parsed = parsearRespuesta(contenido)
    return parsed
  }
}

function extraerContenido(crudo: unknown): string {
  const candidato = crudo as {
    choices?: Array<{ message?: { content?: unknown } }>
  }
  const contenido = candidato?.choices?.[0]?.message?.content
  if (typeof contenido !== 'string' || contenido.trim().length === 0) {
    throw new ErrorIA('contenido_invalido', 'El proveedor devolvió una respuesta vacía.')
  }
  return contenido
}

export function parsearRespuesta(contenido: string): RespuestaEntrevista {
  const sinVallas = contenido
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  let jsonTexto = sinVallas
  if (!jsonTexto.trim().startsWith('{')) {
    const match = jsonTexto.match(/\{[\s\S]*\}/)
    if (!match) {
      throw new ErrorIA('contenido_invalido', 'El proveedor no devolvió un objeto JSON.')
    }
    jsonTexto = match[0]
  }
  let crudo: unknown
  try {
    crudo = JSON.parse(jsonTexto)
  } catch {
    throw new ErrorIA('contenido_invalido', 'El proveedor devolvió JSON inválido.')
  }
  const resultado = respuestaSchema.safeParse(crudo)
  if (!resultado.success) {
    throw new ErrorIA(
      'contenido_invalido',
      'El proveedor devolvió una pregunta inválida.',
      resultado.error.flatten()
    )
  }
  return resultado.data
}
