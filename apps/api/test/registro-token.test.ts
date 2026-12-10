import { describe, it, expect } from 'vitest'
import { crearAppDePrueba, cerrarApp, envDePrueba } from './helpers.js'
import { cargarEnv } from '../src/config/env.js'

const TOKEN = 'token-de-primer-registro-1234567890'

describe('token de primer registro', () => {
  it('exige el token para dar de alta a la primera familia', async () => {
    const { app, contenedor } = await crearAppDePrueba({
      sembrar: false,
      env: envDePrueba({ REGISTRO_TOKEN: TOKEN })
    })
    try {
      const alta = { nombre: 'Familia', email: 'familia@ejemplo.test', password: 'clave-larga-1234' }

      const sinToken = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/registro',
        payload: alta
      })
      expect(sinToken.statusCode).toBe(403)
      expect(sinToken.json().code).toBe('autorizacion')

      const tokenMalo = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/registro',
        headers: { 'x-registro-token': 'otro-token-cualquiera' },
        payload: alta
      })
      expect(tokenMalo.statusCode).toBe(403)

      const tokenBueno = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/registro',
        headers: { 'x-registro-token': TOKEN },
        payload: alta
      })
      expect(tokenBueno.statusCode).toBe(201)
      expect(tokenBueno.json().familiar.email).toBe('familia@ejemplo.test')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('en producción el arranque exige el token: sin él, cualquiera podría reclamar la cuenta', () => {
    const produccion: Record<string, string> = {
      NODE_ENV: 'production',
      IA_MODE: 'real',
      IA_PROVIDER: 'tokenharbor',
      TOKENHARBOR_API_KEY: 'clave-de-prueba',
      REPO_MODE: 'memoria',
      QUEUE_MODE: 'memoria',
      JWT_SECRET: 'secreto-de-produccion-1234567890',
      ADMIN_DEMO_PASSWORD: 'otra-clave-de-produccion',
      DEVICE_DEMO_TOKEN: 'otro-token-de-produccion-123456'
    }
    expect(() => cargarEnv(produccion)).toThrow(/REGISTRO_TOKEN/)
    expect(() => cargarEnv({ ...produccion, REGISTRO_TOKEN: TOKEN })).not.toThrow()
  })
})