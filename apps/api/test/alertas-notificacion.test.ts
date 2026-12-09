import { describe, it, expect } from 'vitest'
import { crearAppDePrueba, drenarCola, cerrarApp, envDePrueba } from './helpers.js'
import { NotificadorWebhook } from '../src/adapters/notificaciones/alertas.js'
import type {
  NotificacionAlerta,
  NotificadorAlertas
} from '../src/ports/notificador-alertas.js'

class NotificadorEspia implements NotificadorAlertas {
  readonly canal = 'espia'
  readonly avisos: NotificacionAlerta[] = []

  async notificar(n: NotificacionAlerta): Promise<void> {
    this.avisos.push(n)
  }
}

class NotificadorRoto implements NotificadorAlertas {
  readonly canal = 'roto'

  async notificar(): Promise<void> {
    throw new Error('el receptor está caído')
  }
}

async function conversarCon(texto: string, notificador: NotificadorAlertas) {
  const prueba = await crearAppDePrueba({ notificador })
  const { contenedor } = prueba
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
    payload: { texto }
  })
  await drenarCola(contenedor)
  return { prueba, sesionId, turnoId: respuesta.json().turno.id }
}

describe('aviso de alertas fuera del panel', () => {
  it('avisa al familiar cuando se detecta una señal de angustia', async () => {
    const espia = new NotificadorEspia()
    const { prueba, sesionId, turnoId } = await conversarCon(
      'Últimamente estoy muy sola y no aguanto más.',
      espia
    )
    try {
      expect(espia.avisos).toHaveLength(1)
      const aviso = espia.avisos[0]
      expect(aviso.sesionId).toBe(sesionId)
      expect(aviso.nivel).toBe('cuidado')
      expect(aviso.tipo).toBe('senal_angustia')
      expect(aviso.mensaje).toContain('angustia')
      expect(aviso.personaNombre.length).toBeGreaterThan(0)

      const alertas = await prueba.contenedor.repos.alertas.listarPorPersona(
        aviso.personaId,
        { limit: 10 }
      )
      expect(alertas.items.some((a) => a.turnoId === turnoId)).toBe(true)
    } finally {
      await cerrarApp(prueba.app, prueba.contenedor)
    }
  })

  it('no avisa en una conversación sin señales', async () => {
    const espia = new NotificadorEspia()
    const { prueba } = await conversarCon(
      'Mi madre hacía un guiso de garbanzos los domingos.',
      espia
    )
    try {
      expect(espia.avisos).toHaveLength(0)
    } finally {
      await cerrarApp(prueba.app, prueba.contenedor)
    }
  })

  it('si el canal falla, el turno se responde y la alerta queda guardada', async () => {
    const { prueba, sesionId } = await conversarCon(
      'A veces me siento un estorbo para todos.',
      new NotificadorRoto()
    )
    try {
      const turnos = await prueba.app.inject({
        method: 'GET',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos?limit=50`,
        headers: { authorization: `Bearer ${prueba.contenedor.env.DEVICE_DEMO_TOKEN}` }
      })
      const items = turnos.json().items as { rol: string; estado: string }[]
      expect(items.some((t) => t.rol === 'ia' && t.estado === 'respondido')).toBe(true)

      const persona = await prueba.contenedor.repos.personas.listar({ limit: 1 })
      const alertas = await prueba.contenedor.repos.alertas.listarPorPersona(
        persona.items[0].id,
        { limit: 10 }
      )
      expect(alertas.items.length).toBeGreaterThan(0)
    } finally {
      await cerrarApp(prueba.app, prueba.contenedor)
    }
  })
})

describe('adaptador de webhook', () => {
  it('envía el aviso como JSON y añade el token si existe', async () => {
    let recibido: { url: string; cuerpo: unknown; auth: string | undefined } | null = null
    const fetchFalso = (async (url: string, init: RequestInit) => {
      recibido = {
        url: String(url),
        cuerpo: JSON.parse(String(init.body)),
        auth: (init.headers as Record<string, string>).authorization
      }
      return new Response('ok', { status: 200 })
    }) as unknown as typeof fetch

    const webhook = new NotificadorWebhook({
      url: 'https://ejemplo.test/hook',
      token: 'secreto',
      fetchImpl: fetchFalso
    })
    await webhook.notificar({
      alertaId: 'a-1',
      personaId: 'p-1',
      personaNombre: 'Carmen',
      sesionId: 's-1',
      nivel: 'cuidado',
      tipo: 'senal_angustia',
      mensaje: 'Se detectaron señales de angustia.',
      createdAt: new Date('2026-12-09T10:00:00.000Z')
    })

    expect(recibido).not.toBeNull()
    const datos = recibido as unknown as {
      url: string
      cuerpo: Record<string, unknown>
      auth: string | undefined
    }
    expect(datos.url).toBe('https://ejemplo.test/hook')
    expect(datos.auth).toBe('Bearer secreto')
    expect(datos.cuerpo.persona).toBe('Carmen')
    expect(datos.cuerpo.motivo).toBe('senal_angustia')
  })

  it('falla si el receptor responde con error', async () => {
    const fetchFalso = (async () =>
      new Response('no', { status: 503 })) as unknown as typeof fetch
    const webhook = new NotificadorWebhook({
      url: 'https://ejemplo.test/hook',
      fetchImpl: fetchFalso
    })
    await expect(
      webhook.notificar({
        alertaId: 'a-1',
        personaId: 'p-1',
        personaNombre: 'Carmen',
        sesionId: 's-1',
        nivel: 'cuidado',
        tipo: 'senal_angustia',
        mensaje: 'x',
        createdAt: new Date()
      })
    ).rejects.toThrow('503')
  })
})
