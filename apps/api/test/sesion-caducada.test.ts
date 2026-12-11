import { describe, it, expect } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CONFIG_DIR, crearAppDePrueba, cerrarApp, drenarCola } from './helpers.js'
import { cargarConfiguracion } from '../src/config/index.js'

/**
 * Lo que pasó en la prueba como cliente: la conversación de Alberto llevaba
 * abierta más de una hora, la sesión caducó y a partir de ahí ni el audio ni
 * el texto entraban. El mensaje decía "mañana seguimos", que era mentira.
 * Caducar tiene que rotar la sesión, no cerrarle la puerta a nadie.
 */
function configConSesionCorta() {
  const dir = mkdtempSync(join(tmpdir(), 'mv-sesion-corta-'))
  cpSync(CONFIG_DIR, dir, { recursive: true })
  const ruta = join(dir, 'limits.yaml')
  writeFileSync(
    ruta,
    readFileSync(ruta, 'utf8')
      .replace('maxDuracionMs: 3600000', 'maxDuracionMs: 50')
      .replace('inactividadCierreMs: 900000', 'inactividadCierreMs: 50')
  )
  return cargarConfiguracion(dir)
}

const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms))

describe('sesión caducada', () => {
  it('el turno sigue en una sesión nueva en vez de rebotar', async () => {
    const config = configConSesionCorta()
    const { app, contenedor, env } = await crearAppDePrueba({ config })
    try {
      const cabeceras = { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      const creada = await app.inject({
        method: 'POST',
        url: '/api/v1/ella/sesiones',
        headers: cabeceras
      })
      const original = creada.json().sesion.id as string
      expect(creada.statusCode).toBe(201)

      await esperar(120)

      const turno = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${original}/turnos`,
        headers: cabeceras,
        payload: { texto: 'En la cocina había un horno de leña y mi madre hacía pan los sábados.' }
      })
      expect(turno.statusCode).toBe(202)

      const cuerpo = turno.json()
      expect(cuerpo.sesion.id).not.toBe(original)
      expect(cuerpo.turno.sesionId).toBe(cuerpo.sesion.id)

      // La nueva es la activa: al recargar, la persona sigue donde estaba.
      const activa = await app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: cabeceras
      })
      expect(activa.json().sesion.id).toBe(cuerpo.sesion.id)

      // La conversación nueva empieza por lo que contó, sin repetir la
      // pregunta de apertura en mitad del relato.
      const lista = await app.inject({
        method: 'GET',
        url: `/api/v1/ella/sesiones/${cuerpo.sesion.id}/turnos?limit=10`,
        headers: cabeceras
      })
      // La conversación nueva empieza por lo que contó, sin repetir la
      // pregunta de apertura en mitad del relato.
      const items = (lista.json().items as Array<{ rol: string; createdAt: string }>).sort(
        (a, b) => a.createdAt.localeCompare(b.createdAt)
      )
      expect(items[0].rol).toBe('usuaria')

      // Y el turno se procesa igual: la conversación no se queda a medias.
      await drenarCola(contenedor)
      const despues = await app.inject({
        method: 'GET',
        url: `/api/v1/ella/sesiones/${cuerpo.sesion.id}/turnos?limit=10`,
        headers: cabeceras
      })
      const siguientes = (despues.json().items as Array<{ rol: string; createdAt: string }>).sort(
        (a, b) => a.createdAt.localeCompare(b.createdAt)
      )
      expect(siguientes).toHaveLength(2)
      expect(siguientes[1].rol).toBe('ia')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('una sesión cerrada a propósito sí rechaza el turno', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const cabeceras = { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      const creada = await app.inject({
        method: 'POST',
        url: '/api/v1/ella/sesiones',
        headers: cabeceras
      })
      const sesionId = creada.json().sesion.id as string
      await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/cerrar`,
        headers: cabeceras
      })
      const turno = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: cabeceras,
        payload: { texto: 'Una respuesta más' }
      })
      expect(turno.statusCode).toBe(409)
      expect(turno.json().code).toBe('sesion_cerrada')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
