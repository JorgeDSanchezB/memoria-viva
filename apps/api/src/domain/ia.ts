import type { Limites } from '../config/limits.js'
import { ErrorDominio } from './errors.js'

export interface EntradaHistorial {
  rol: 'usuaria' | 'ia'
  texto: string
}

export interface ContextoEntrevista {
  nombrePersona: string
  etapaActual: string
  preguntaSugerida: string
  historial: EntradaHistorial[]
  senalesAngustia: string[]
}

export interface MensajePrompt {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/**
 * Construye el prompt que se envía al proveedor. Solo entra texto transcripto:
 * nunca audio bruto ni atributos marcados como sensibles (x-sensible).
 */
export function construirPrompt(
  contexto: ContextoEntrevista,
  limites: Limites
): MensajePrompt[] {
  const historial = contexto.historial.slice(-limites.ia.maxEntradasHistorial)
  const lineas = historial.map((h) => `${h.rol === 'usuaria' ? 'Usuaria' : 'Entrevistadora'}: ${h.texto}`)
  const system = [
    'Eres la entrevistadora de Memoria Viva, una aplicación que ayuda a una persona mayor a reconstruir su historia de vida.',
    'Hablas en castellano neutro, con calidez y respeto, sin infantilizar.',
    'Tu única tarea es hacer UNA pregunta de cada vez, breve y fácil de responder de viva voz.',
    'No das consejos médicos, no diagnosticas y no sustituyes a ningún profesional.',
    'No inventes hechos sobre la persona. Si el contexto no alcanza, formula la pregunta sugerida.',
    'No menciones datos sensibles ni notas privadas aunque aparezcan en el contexto.',
    'Devuelve exclusivamente un objeto JSON con esta forma: {"pregunta": "...", "cierreSugerido": false}.',
    `La pregunta no debe superar ${limites.ia.maxTokensRespuesta} tokens.`
  ].join(' ')

  const usuario = [
    `Nombre de la persona: ${contexto.nombrePersona}.`,
    `Etapa de vida actual: ${contexto.etapaActual}.`,
    `Pregunta sugerida del banco: ${contexto.preguntaSugerida}`,
    contexto.senalesAngustia.length > 0
      ? `La usuaria ha mencionado señales de angustia (${contexto.senalesAngustia.join(', ')}). Formula una pregunta de cuidado y devuelve cierreSugerido=true.`
      : 'No hay señales de angustia en este turno.',
    'Conversación reciente:',
    lineas.length > 0 ? lineas.join('\n') : '(aún no hay mensajes previos)'
  ].join('\n')

  return [
    { role: 'system', content: system },
    { role: 'user', content: usuario }
  ]
}

export function calcularBackoffMs(intento: number, limites: Limites): number {
  const base = limites.ia.backoffInicialMs * Math.pow(limites.ia.backoffMultiplicador, intento)
  return Math.min(base, limites.ia.backoffMaxMs)
}

/**
 * Ejecuta una operación con reintentos exponenciales. La espera es real pero
 * corta en las pruebas (backoff configurable a 1 ms).
 *
 * Un error de dominio 4xx no se reintenta: repetir la misma petición no puede
 * arreglarlo. Es el caso de un audio que llegó sin transcripción; esperar tres
 * reintentos solo dejaría a la persona mirando un "te escucho" que ya no va a
 * terminar.
 */
export async function ejecutarConReintentos<T>(
  operacion: (intento: number) => Promise<T>,
  limiteReintentos: number,
  esperar: (ms: number) => Promise<void>,
  calcularBackoff: (intento: number) => number
): Promise<{ resultado: T; intentos: number }> {
  let ultimoError: unknown
  for (let intento = 1; intento <= limiteReintentos; intento += 1) {
    try {
      return { resultado: await operacion(intento), intentos: intento }
    } catch (error) {
      ultimoError = error
      if (error instanceof ErrorDominio && error.status < 500) break
      if (intento < limiteReintentos) {
        await esperar(calcularBackoff(intento))
      }
    }
  }
  throw ultimoError
}
