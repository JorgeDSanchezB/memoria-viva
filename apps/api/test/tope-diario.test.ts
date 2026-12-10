import { describe, it, expect } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CONFIG_DIR, crearAppDePrueba, cerrarApp } from './helpers.js'
import { cargarConfiguracion } from '../src/config/index.js'

/** Copia la config con el tope diario encendido (por defecto está en 0). */
function configConTopeDiario(tope: number) {
  const dir = mkdtempSync(join(tmpdir(), 'mv-tope-diario-'))
  cpSync(CONFIG_DIR, dir, { recursive: true })
  const ruta = join(dir, 'limits.yaml')
  writeFileSync(
    ruta,
    readFileSync(ruta, 'utf8').replace('maxTurnosPorDia: 0', `maxTurnosPorDia: ${tope}`)
  )
  return cargarConfiguracion(dir)
}

describe('tope diario de turnos por persona', () => {
  it('corta la conversación al llegar al tope del día, sumando sesiones', async () => {
    const config = configConTopeDiario(2)
    const { app, contenedor, env } = await crearAppDePrueba({ config })
    try {
      const cabeceras = { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      const abierta = await app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: cabeceras
      })
      let sesionId = abierta.json().sesion?.id as string | undefined
      if (!sesionId) {
        const creada = await app.inject({
          method: 'POST',
          url: '/api/v1/ella/sesiones',
          headers: cabeceras
        })
        sesionId = creada.json().sesion.id as string
      }

      for (let i = 0; i < 2; i += 1) {
        const turno = await app.inject({
          method: 'POST',
          url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
          headers: cabeceras,
          payload: { texto: `Respuesta ${i + 1}` }
        })
        expect(turno.statusCode).toBe(202)
      }

      const tercero = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: cabeceras,
        payload: { texto: 'Respuesta 3' }
      })
      expect(tercero.statusCode).toBe(409)
      expect(tercero.json().code).toBe('limite_turnos_diario')
      expect(tercero.json().detail).toContain('Mañana seguimos')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('con el tope en 0 (por defecto) no hay límite diario', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      expect(contenedor.config.limites.sesion.maxTurnosPorDia).toBe(0)
      const cabeceras = { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      const abierta = await app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: cabeceras
      })
      let sesionId = abierta.json().sesion?.id as string | undefined
      if (!sesionId) {
        const creada = await app.inject({
          method: 'POST',
          url: '/api/v1/ella/sesiones',
          headers: cabeceras
        })
        sesionId = creada.json().sesion.id as string
      }
      for (let i = 0; i < 3; i += 1) {
        const turno = await app.inject({
          method: 'POST',
          url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
          headers: cabeceras,
          payload: { texto: `Respuesta ${i + 1}` }
        })
        expect(turno.statusCode).toBe(202)
      }
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})