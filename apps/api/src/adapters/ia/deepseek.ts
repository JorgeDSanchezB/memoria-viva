import { z } from 'zod'
import type { EntrevistadorIA, PeticionEntrevista, RespuestaEntrevista } from '../../ports/entrevistador-ia.js'
import { ErrorConfiguracion, ErrorIA } from '../../domain/errors.js'

const recuerdoSchema = z.object({
  titulo: z.string().min(3).max(200),
  descripcion: z.string().min(10).max(4000),
  tipo: z.string().max(40).optional().default('anecdota'),
  etiquetas: z.array(z.string().max(40)).max(6).optional().default([])
})

const respuestaSchema = z.object({
  pregunta: z.string().min(5).max(500),
  cierreSugerido: z.boolean().optional().default(false),
  // El modelo puede no encontrar nada que guardar: entonces devuelve null.
  recuerdo: recuerdoSchema.nullable().optional().default(null)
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
    const trato = peticion.genero
      ? `La persona es ${peticion.genero === 'masculino' ? 'un hombre' : 'una mujer'}: concuerda en ${peticion.genero === 'masculino' ? 'masculino' : 'femenino'} (nunca uses el otro género).`
      : 'No consta el género de la persona: usa un trato neutro y evita adjetivos y participios con género.'
    const system = [
      'Eres una entrevistadora cálida y respetuosa de una persona mayor.',
      'Haces exactamente una pregunta breve, en castellano neutro, sin infantilizar.',
      'No das consejos médicos ni diagnósticos.',
      trato,
      'Además de la pregunta, separas lo que la persona acaba de contar en un recuerdo:',
      'un título corto y concreto (máximo 68 caracteres), el relato completo con sus palabras,',
      'y un tipo entre anecdota, persona, objeto o carta.',
      'No inventes nada: si no hay relato aprovechable, devuelve "recuerdo": null.',
      'Respondes solo con JSON: {"pregunta": string, "cierreSugerido": boolean, "recuerdo": {"titulo": string, "descripcion": string, "tipo": string, "etiquetas": string[]} | null}.'
    ].join(' ')
    const user = [
      `Persona: ${peticion.nombrePersona}.`,
      `Etapa: ${peticion.etapaActual}.`,
      `Pregunta sugerida: ${peticion.preguntaSugerida}`,
      `Lo que acaba de contar: ${peticion.respuestaUsuaria || '(sin respuesta)'}`,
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
  const datos = resultado.data
  return {
    pregunta: datos.pregunta,
    cierreSugerido: datos.cierreSugerido,
    recuerdo: datos.recuerdo
      ? {
          tipo: datos.recuerdo.tipo ?? 'anecdota',
          titulo: datos.recuerdo.titulo,
          descripcion: datos.recuerdo.descripcion,
          etiquetas: datos.recuerdo.etiquetas ?? []
        }
      : null
  }
}
