import { describe, it, expect } from 'vitest'
import { crearAppDePrueba, drenarCola, cerrarApp, envDePrueba, configConBackoffCorto } from './helpers.js'
import { FakeDeepSeekEntrevistador } from '../src/adapters/ia/fake.js'
import { crearContenedor } from '../src/container.js'
import { ColaMemoria } from '../src/adapters/cola/memoria.js'

describe('tolerancia a fallos del adaptador de IA', () => {
  it('conserva la conversación y reintenta con backoff hasta agotar intentos', async () => {
    const corta = configConBackoffCorto()
    const prueba = await crearAppDePrueba({
      config: corta.config,
      env: envDePrueba({ CONFIG_DIR: corta.dir }),
      entrevistador: new FakeDeepSeekEntrevistador({ modo: 'fallo' })
    })
    const { app, contenedor, config } = prueba
    try {
      const sesion = await prueba.app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: { authorization: `Bearer ${contenedor.env.DEVICE_DEMO_TOKEN}` }
      })
      const sesionId = sesion.json().sesion.id

      const respuesta = await prueba.app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: { authorization: `Bearer ${contenedor.env.DEVICE_DEMO_TOKEN}` },
        payload: { texto: 'Mi abuela me enseñó a coser en el patio de casa.' }
      })
      expect(respuesta.statusCode).toBe(202)
      const turnoId = respuesta.json().turno.id

      await drenarCola(contenedor)

      const turnos = await prueba.app.inject({
        method: 'GET',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos?limit=50`,
        headers: { authorization: `Bearer ${contenedor.env.DEVICE_DEMO_TOKEN}` }
      })
      const turno = turnos.json().items.find((t: { id: string }) => t.id === turnoId)
      expect(turno.estado).toBe('requiere_revision')
      expect(turno.transcripcion).toBe('Mi abuela me enseñó a coser en el patio de casa.')
      expect(turno.intentos).toBe(config.limites.ia.maxReintentos)

      const recuperado = await crearContenedor({
        env: contenedor.env,
        config: contenedor.config,
        repos: contenedor.repos,
        entrevistador: new FakeDeepSeekEntrevistador(),
        cola: new ColaMemoria({
          procesarTurno: async () => undefined,
          generarLibro: async () => undefined
        })
      })
      const resultado = await recuperado.procesador.procesar(turnoId)
      expect(resultado.ok).toBe(true)
      const turnosFinales = await contenedor.repos.turnos.listarPorSesion(sesionId, { limit: 50 })
      expect(turnosFinales.items.filter((t) => t.rol === 'ia')).toHaveLength(2)
      await recuperado.cerrar()
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('marca el error de contenido inválido sin perder el turno', async () => {
    const corta = configConBackoffCorto()
    const prueba = await crearAppDePrueba({
      config: corta.config,
      env: envDePrueba({ CONFIG_DIR: corta.dir }),
      entrevistador: new FakeDeepSeekEntrevistador({ modo: 'invalido' })
    })
    try {
      const sesion = await prueba.app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: { authorization: `Bearer ${prueba.contenedor.env.DEVICE_DEMO_TOKEN}` }
      })
      const respuesta = await prueba.app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesion.json().sesion.id}/turnos`,
        headers: { authorization: `Bearer ${prueba.contenedor.env.DEVICE_DEMO_TOKEN}` },
        payload: { texto: 'Contenido de prueba' }
      })
      await drenarCola(prueba.contenedor)
      const turnos = await prueba.app.inject({
        method: 'GET',
        url: `/api/v1/ella/sesiones/${sesion.json().sesion.id}/turnos`,
        headers: { authorization: `Bearer ${prueba.contenedor.env.DEVICE_DEMO_TOKEN}` }
      })
      const turno = turnos.json().items.find((t: { id: string }) => t.id === respuesta.json().turno.id)
      expect(turno.errorCodigo).toBe('ia_contenido_invalido')
    } finally {
      await cerrarApp(prueba.app, prueba.contenedor)
    }
  })

  it('ofrece cierre y notifica al familiar ante señales de angustia', async () => {
    const prueba = await crearAppDePrueba({
      entrevistador: new FakeDeepSeekEntrevistador({ modo: 'angustia' })
    })
    try {
      const sesion = await prueba.app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: { authorization: `Bearer ${prueba.contenedor.env.DEVICE_DEMO_TOKEN}` }
      })
      const sesionId = sesion.json().sesion.id
      await prueba.app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: { authorization: `Bearer ${prueba.contenedor.env.DEVICE_DEMO_TOKEN}` },
        payload: { texto: 'Estoy muy sola y no quiero seguir.' }
      })
      await drenarCola(prueba.contenedor)

      const actualizada = await prueba.contenedor.repos.sesiones.obtenerPorId(sesionId)
      expect(actualizada?.cierreSugerido).toBe(true)

      const jwt = await (
        await prueba.app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: {
            email: prueba.env.ADMIN_DEMO_EMAIL,
            password: prueba.env.ADMIN_DEMO_PASSWORD
          }
        })
      ).json()
      const personaId = actualizada!.personaId
      const alertas = await prueba.app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/alertas`,
        headers: { authorization: `Bearer ${jwt.token}` }
      })
      expect(alertas.json().items.length).toBeGreaterThanOrEqual(1)
      expect(alertas.json().items[0].tipo).toBe('senal_angustia')
    } finally {
      await cerrarApp(prueba.app, prueba.contenedor)
    }
  })
})
