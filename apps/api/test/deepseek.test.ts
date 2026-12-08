import { describe, it, expect } from 'vitest'
import {
  DeepSeekEntrevistador,
  parsearRespuesta
} from '../src/adapters/ia/deepseek.js'
import type { PeticionEntrevista } from '../src/ports/entrevistador-ia.js'

const peticion: PeticionEntrevista = {
  nombrePersona: 'María',
  etapaActual: 'infancia',
  preguntaSugerida: '¿Cuál es tu primer recuerdo de la casa donde creciste?',
  historial: [{ rol: 'usuaria', texto: 'Un patio con un limonero' }],
  senalesAngustia: []
}

function adaptadorCon(fetchImpl: typeof fetch): DeepSeekEntrevistador {
  return new DeepSeekEntrevistador({
    apiKey: 'clave-falsa',
    model: 'modelo-falso',
    baseUrl: 'https://proveedor.invalid',
    timeoutMs: 1000,
    maxTokens: 100,
    fetchImpl
  })
}

describe('adaptador DeepSeek', () => {
  it('parsea una respuesta válida', () => {
    const respuesta = parsearRespuesta('{"pregunta":"¿Cómo era tu casa?","cierreSugerido":false}')
    expect(respuesta.pregunta).toBe('¿Cómo era tu casa?')
    expect(respuesta.cierreSugerido).toBe(false)
  })

  it('acepta JSON delimitado por vallas', () => {
    const respuesta = parsearRespuesta('```json\n{"pregunta":"¿Quién te cuidaba?","cierreSugerido":true}\n```')
    expect(respuesta.cierreSugerido).toBe(true)
  })

  it('rechaza contenido que no es JSON', () => {
    expect(() => parsearRespuesta('Aquí no hay JSON')).toThrow(/JSON/)
  })

  it('mapea un 429 a error de rate limit', async () => {
    const adaptador = adaptadorCon(
      (async () => new Response('limit', { status: 429 })) as unknown as typeof fetch
    )
    await expect(adaptador.entrevistar(peticion)).rejects.toMatchObject({ tipo: 'rate_limit' })
  })

  it('mapea un timeout a error de timeout', async () => {
    const adaptador = adaptadorCon(
      (async () => {
        const error = new Error('timeout')
        error.name = 'TimeoutError'
        throw error
      }) as unknown as typeof fetch
    )
    await expect(adaptador.entrevistar(peticion)).rejects.toMatchObject({ tipo: 'timeout' })
  })

  it('mapea una respuesta vacía a contenido inválido', async () => {
    const adaptador = adaptadorCon(
      (async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: '' } }] }), {
          status: 200
        })) as unknown as typeof fetch
    )
    await expect(adaptador.entrevistar(peticion)).rejects.toMatchObject({
      tipo: 'contenido_invalido'
    })
  })
})
