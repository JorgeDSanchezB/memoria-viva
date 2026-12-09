import { z } from 'zod'
import type {
  PeticionRedaccion,
  RedactorLibro,
  RespuestaRedaccion
} from '../../ports/redactor-libro.js'
import { ErrorConfiguracion, ErrorIA } from '../../domain/errors.js'

const respuestaSchema = z.object({
  introduccion: z.string().min(1).max(1200),
  parrafos: z.array(z.string().min(1).max(2500)).min(1).max(20)
})

export interface OpcionesRedactorIA {
  apiKey: string
  model: string
  baseUrl: string
  timeoutMs: number
  maxTokens: number
  proveedor?: string
  fetchImpl?: typeof fetch
}

/**
 * Redactor real sobre una API compatible con OpenAI. Recibe solo el texto de
 * los recuerdos (nunca audio, fotos ni atributos marcados como sensibles) y
 * devuelve un capítulo narrado en primera persona, sin inventar hechos.
 */
export class RedactorIaLibro implements RedactorLibro {
  readonly proveedor: string

  constructor(private readonly opciones: OpcionesRedactorIA) {
    this.proveedor = opciones.proveedor ?? 'ia'
  }

  async redactar(peticion: PeticionRedaccion): Promise<RespuestaRedaccion> {
    if (!this.opciones.apiKey) {
      throw new ErrorConfiguracion(`Falta la clave del proveedor de IA (${this.proveedor}).`)
    }
    const system = [
      'Eres un editor literario que ayuda a una persona mayor a convertir sus recuerdos en un libro.',
      'Escribes en primera persona, en castellano neutro, con frases claras y cálidas, sin infantilizar.',
      'La introducción y todos los párrafos van en primera persona: es la persona quien cuenta su vida.',
      'No te dirijas a la persona por su nombre ni hables de ella en tercera persona.',
      'No inventas hechos, nombres, fechas ni emociones que no aparezcan en los recuerdos.',
      'No añades consejos, diagnósticos ni valoraciones moralizantes.',
      'Devuelves solo JSON con la forma {"introduccion": string, "parrafos": string[]}.'
    ].join(' ')
    const user = [
      `Persona: ${peticion.persona}.`,
      `Etapa de su vida: ${peticion.etapa}.`,
      'Recuerdos disponibles, en sus propias palabras:',
      ...peticion.recuerdos.map((r, i) => {
        const detalles = Object.entries(r.detalles)
          .map(([clave, valor]) => `${clave}: ${valor}`)
          .join('; ')
        return `${i + 1}. ${r.titulo}\n${r.texto}${detalles ? `\n(${detalles})` : ''}`
      }),
      'Escribe una introducción breve del capítulo (2-3 frases) y entre 3 y 8 párrafos que hilen los recuerdos en un relato continuo. No repitas los títulos como encabezados.'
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
            temperature: 0.6,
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
          ? 'El proveedor de IA tardó demasiado en redactar el capítulo.'
          : 'No se pudo contactar con el proveedor de IA.'
      )
    }

    if (respuesta.status === 401 || respuesta.status === 403) {
      throw new ErrorConfiguracion('La clave del proveedor de IA no es válida.')
    }
    if (!respuesta.ok) {
      throw new ErrorIA(
        respuesta.status === 429 ? 'rate_limit' : 'servidor',
        `El proveedor de IA respondió ${respuesta.status}.`
      )
    }

    const crudo = (await respuesta.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>
    }
    const contenido = crudo?.choices?.[0]?.message?.content
    if (typeof contenido !== 'string' || contenido.trim().length === 0) {
      throw new ErrorIA('contenido_invalido', 'El proveedor devolvió una respuesta vacía.')
    }
    return parsearCapitulo(contenido)
  }
}

export function parsearCapitulo(contenido: string): RespuestaRedaccion {
  const limpio = contenido
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
  let jsonTexto = limpio
  if (!jsonTexto.startsWith('{')) {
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
      'El proveedor devolvió un capítulo inválido.',
      resultado.error.flatten()
    )
  }
  return resultado.data
}
