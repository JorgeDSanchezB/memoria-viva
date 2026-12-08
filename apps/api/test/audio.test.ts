import { describe, it, expect } from 'vitest'
import { crearAppDePrueba, drenarCola, loginAdmin, cerrarApp, configConBackoffCorto, envDePrueba } from './helpers.js'
import type { Transcriptor } from '../src/ports/transcriptor.js'

describe('audio: nunca se pierde y se sirve con autorización', () => {
  it('guarda el audio, lo expone en la exportación y respeta la revocación', async () => {
    const prueba = await crearAppDePrueba({ recuerdos: 0 })
    const { app, contenedor, env } = prueba
    try {
      const jwt = await loginAdmin(app, env)
      const personas = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${jwt}` }
      })
      const personaId = personas.json().items[0].id
      const sesion = await app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      })
      const sesionId = sesion.json().sesion.id
      const audio = Buffer.from('RIFF-WEBM-AUDIO-DE-PRUEBE').toString('base64')

      const turno = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` },
        payload: { audioBase64: audio, mime: 'audio/webm', texto: 'Audio de prueba' }
      })
      expect(turno.statusCode).toBe(202)
      await drenarCola(contenedor)

      const exportacion = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/exportacion`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      const turnos = exportacion.json().sesiones
        .flatMap((s: { turnos: unknown[] }) => s.turnos)
        .filter((t: { audioUrl: string | null }) => t.audioUrl !== null)
      expect(turnos.length).toBeGreaterThan(0)
      const url = turnos[0].audioUrl

      const directo = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      })
      expect(directo.statusCode).toBe(200)
      expect(directo.headers['content-type']).toContain('audio/webm')
      expect(directo.rawPayload.length).toBeGreaterThan(0)

      const dispositivos = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/dispositivos`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      await app.inject({
        method: 'DELETE',
        url: `/api/v1/admin/dispositivos/${dispositivos.json().items[0].id}`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      const trasRevocar = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      })
      expect(trasRevocar.statusCode).toBe(403)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})


describe('fallo de transcripción', () => {
  it('conserva el audio y marca el turno para revisión', async () => {
    const transcriptorFallo: Transcriptor = {
      modo: 'fallo',
      transcribir: async () => {
        throw new Error('fallo forzado de transcripción')
      }
    }
    const corta = configConBackoffCorto()
    const prueba = await crearAppDePrueba({
      config: corta.config,
      env: envDePrueba({ CONFIG_DIR: corta.dir }),
      recuerdos: 0,
      transcriptor: transcriptorFallo
    })
    const { app, contenedor, env } = prueba
    try {
      const sesion = await app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      })
      const respuesta = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesion.json().sesion.id}/turnos`,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` },
        payload: {
          audioBase64: Buffer.from('RIFF-AUDIO-SIN-TEXTO').toString('base64'),
          mime: 'audio/webm'
        }
      })
      expect(respuesta.statusCode).toBe(202)
      await drenarCola(contenedor)

      const jwt = await loginAdmin(app, env)
      const personas = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${jwt}` }
      })
      const exportacion = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personas.json().items[0].id}/exportacion`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      const turnos = exportacion.json().sesiones.flatMap((s: { turnos: Array<Record<string, unknown>> }) => s.turnos)
      const turno = turnos.find((t) => t.audioUrl !== null)
      expect(turno).toBeTruthy()
      expect(turno!.estado).toBe('requiere_revision')
      expect(String(turno!.errorCodigo)).toMatch(/stt|transcripci/i)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
