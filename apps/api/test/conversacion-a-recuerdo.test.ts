import { describe, it, expect } from 'vitest'
import {
  crearAppDePrueba,
  drenarCola,
  cerrarApp,
  loginAdmin,
  personaIdDePrueba
} from './helpers.js'
import { extraerRecuerdoHeuristico, sanearRecuerdo } from '../src/domain/extraccion.js'
import { textoDePregunta } from '../src/config/preguntas.js'

/**
 * Lo que se rompió en la prueba como cliente: la conversación guardaba turnos
 * pero nunca llegaba al archivo familiar, así que el panel se quedaba vacío.
 */

async function sesionActiva(
  app: Awaited<ReturnType<typeof crearAppDePrueba>>['app'],
  token: string
): Promise<string> {
  const abierta = await app.inject({
    method: 'POST',
    url: '/api/v1/ella/sesiones',
    headers: { authorization: `Bearer ${token}` }
  })
  expect(abierta.statusCode).toBe(201)
  return abierta.json().sesion.id as string
}

describe('de la conversación al archivo', () => {
  it('un turno respondido deja un recuerdo en borrador, con título de su primera frase', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({ recuerdos: 0 })
    try {
      const sesionId = await sesionActiva(app, env.DEVICE_DEMO_TOKEN)
      const turno = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` },
        payload: {
          texto:
            'Me crié en un pueblo de la Mancha. Mi padre tenía una mula y salíamos al campo antes de que amaneciera.'
        }
      })
      expect(turno.statusCode).toBe(202)
      await drenarCola(contenedor)

      const personaId = await personaIdDePrueba(contenedor)
      const jwt = await loginAdmin(app, env)
      const lista = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/recuerdos?limit=10`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      const items = lista.json().items as Array<Record<string, unknown>>
      expect(items).toHaveLength(1)
      expect(items[0].estado).toBe('borrador')
      expect(items[0].titulo).toBe('Me crié en un pueblo de la Mancha')
      expect(items[0].atributos).toMatchObject({ etapa: 'infancia' })
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('un turno de voz sin transcripción conserva el audio y pide revisión', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({ recuerdos: 0 })
    try {
      const sesionId = await sesionActiva(app, env.DEVICE_DEMO_TOKEN)
      const boundary = '----memoria-viva-voz'
      const cuerpo = Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="duracionMs"\r\n\r\n2400\r\n`
        ),
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="turno.webm"\r\nContent-Type: audio/webm\r\n\r\n`
        ),
        Buffer.alloc(2048, 9),
        Buffer.from(`\r\n--${boundary}--\r\n`)
      ])
      const turno = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: {
          authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}`,
          'content-type': `multipart/form-data; boundary=${boundary}`
        },
        payload: cuerpo
      })
      expect(turno.statusCode).toBe(202)
      await drenarCola(contenedor)

      const turnos = await app.inject({
        method: 'GET',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      })
      const usuaria = (turnos.json().items as Array<Record<string, unknown>>).find(
        (t) => t.rol === 'usuaria'
      )
      // Sin texto no se inventa una respuesta: el turno queda para revisión y
      // la persona ve que tiene que escribirlo (antes se guardaba una frase de
      // relleno como si fuera algo que ella había contado).
      expect(usuaria?.estado).toBe('requiere_revision')
      expect(usuaria?.errorCodigo).toBe('stt_sin_texto')
      // Reintentar no puede arreglar que no llegara texto: un solo intento.
      expect(usuaria?.intentos).toBe(1)

      // El audio sí se conserva y la familia puede recuperarlo.
      const personaId = await personaIdDePrueba(contenedor)
      const jwt = await loginAdmin(app, env)
      const exportacion = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/exportacion`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      const archivado = exportacion
        .json()
        .sesiones.flatMap((s: { turnos: Array<Record<string, unknown>> }) => s.turnos)
        .find((t: Record<string, unknown>) => t.id === usuaria?.id)
      expect(archivado?.audioUrl).toBeTruthy()
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})

describe('extracción de recuerdos', () => {
  it('no inventa recuerdos con saludos ni negativas', () => {
    expect(extraerRecuerdoHeuristico('Hola')).toBeNull()
    expect(extraerRecuerdoHeuristico('No me acuerdo.')).toBeNull()
    expect(extraerRecuerdoHeuristico('   ')).toBeNull()
  })

  it('una respuesta corta con contenido deja recuerdo: no se descarta en silencio', () => {
    // En la prueba como cliente, "mi mamá" se guardó como turno pero no dejó
    // recuerdo, y desde fuera eso se ve igual que "no se guarda nada".
    const recuerdo = extraerRecuerdoHeuristico('mi mamá')
    expect(recuerdo).not.toBeNull()
    expect(recuerdo?.titulo).toBe('Mi mamá')
    expect(recuerdo?.descripcion).toBe('mi mamá')
  })

  it('un turno corto termina en el archivo familiar', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({ recuerdos: 0 })
    try {
      const sesionId = await sesionActiva(app, env.DEVICE_DEMO_TOKEN)
      const turno = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` },
        payload: { texto: 'mi mamá' }
      })
      expect(turno.statusCode).toBe(202)
      await drenarCola(contenedor)

      const personaId = await personaIdDePrueba(contenedor)
      const jwt = await loginAdmin(app, env)
      const lista = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/recuerdos?limit=10`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      const items = lista.json().items as Array<Record<string, unknown>>
      expect(items).toHaveLength(1)
      expect(items[0].titulo).toBe('Mi mamá')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('recorta el título en palabra, sin cortar a mitad', () => {
    const texto =
      'Aquel verano de mil novecientos sesenta y dos fuimos todos los hermanos a la casa del tío Ramón en la sierra.'
    const recuerdo = extraerRecuerdoHeuristico(texto)
    expect(recuerdo?.titulo.endsWith('…')).toBe(true)
    expect(recuerdo?.titulo.length).toBeLessThanOrEqual(69)
    expect(recuerdo?.descripcion).toBe(texto)
  })

  it('descarta un recuerdo del modelo sin cuerpo o con tipo inventado', () => {
    expect(sanearRecuerdo({ titulo: 'x', descripcion: 'corto' }, ['anecdota'])).toBeNull()
    const valido = sanearRecuerdo(
      { titulo: 'La casa del pueblo', descripcion: 'Una casa con patio y parra.', tipo: 'inventado' },
      ['anecdota']
    )
    expect(valido?.tipo).toBe('anecdota')
  })
})

describe('concordancia de género en las preguntas', () => {
  const pregunta = {
    texto: '¿Cómo era una mañana cualquiera en tu casa cuando eras niña?',
    textoMasculino: '¿Cómo era una mañana cualquiera en tu casa cuando eras niño?'
  }

  it('usa la variante masculina cuando la persona es un hombre', () => {
    expect(textoDePregunta(pregunta, 'masculino')).toContain('niño')
  })

  it('usa el texto base con femenino y con género desconocido', () => {
    expect(textoDePregunta(pregunta, 'femenino')).toContain('niña')
    expect(textoDePregunta(pregunta, null)).toContain('niña')
  })
})
