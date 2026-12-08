import { describe, it, expect } from 'vitest'
import { crearAppDePrueba, cerrarApp } from './helpers.js'

describe('sondas de operación', () => {
  it('expone vida y disponibilidad sin autenticación', async () => {
    const { app, contenedor } = await crearAppDePrueba({ recuerdos: 0 })
    try {
      const vida = await app.inject({ method: 'GET', url: '/api/v1/salud' })
      expect(vida.statusCode).toBe(200)
      expect(vida.json().estado).toBe('ok')
      expect(vida.json().proveedorIA).toBeTruthy()

      const alias = await app.inject({ method: 'GET', url: '/health' })
      expect(alias.statusCode).toBe(200)

      const listo = await app.inject({ method: 'GET', url: '/api/v1/salud/listo' })
      expect(listo.statusCode).toBe(200)
      expect(listo.json().estado).toBe('listo')
      expect(listo.json().comprobaciones.repositorios).toBe('ok')

      const listoAlias = await app.inject({ method: 'GET', url: '/ready' })
      expect(listoAlias.statusCode).toBe(200)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('marca 503 cuando los repositorios fallan', async () => {
    const { app, contenedor } = await crearAppDePrueba({ recuerdos: 0 })
    try {
      contenedor.repos.personas.contar = async () => {
        throw new Error('base de datos caída')
      }
      const listo = await app.inject({ method: 'GET', url: '/api/v1/salud/listo' })
      expect(listo.statusCode).toBe(503)
      expect(listo.json().estado).toBe('degradado')
      expect(listo.json().comprobaciones.repositorios).toBe('error')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
