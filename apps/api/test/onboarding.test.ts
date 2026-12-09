import { describe, it, expect } from 'vitest'
import { crearAppDePrueba, cerrarApp, loginAdmin } from './helpers.js'

describe('alta de la familia', () => {
  it('permite registrar la primera cuenta y entrar con ella', async () => {
    const { app, contenedor } = await crearAppDePrueba({ sembrar: false })
    try {
      const registro = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/registro',
        payload: { nombre: 'Jorge', email: 'jorge@ejemplo.test', password: 'clave-larga-2026' }
      })
      expect(registro.statusCode).toBe(201)
      expect(registro.json().token).toBeTruthy()

      const sesion = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/sesion',
        headers: { authorization: `Bearer ${registro.json().token}` }
      })
      expect(sesion.statusCode).toBe(200)
      expect(sesion.json().familiar.rol).toBe('admin')

      const login = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'jorge@ejemplo.test', password: 'clave-larga-2026' }
      })
      expect(login.statusCode).toBe(200)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('cierra el registro cuando ya hay una familia', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({ recuerdos: 0 })
    try {
      const registro = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/registro',
        payload: { nombre: 'Otra', email: 'otra@ejemplo.test', password: 'clave-larga-2026' }
      })
      expect(registro.statusCode).toBe(403)
      // La cuenta sembrada sigue funcionando.
      await expect(loginAdmin(app, env)).resolves.toBeTruthy()
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('rechaza una contraseña demasiado corta', async () => {
    const { app, contenedor } = await crearAppDePrueba({ sembrar: false })
    try {
      const registro = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/registro',
        payload: { nombre: 'Ana', email: 'ana@ejemplo.test', password: 'corta' }
      })
      expect(registro.statusCode).toBe(422)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})

describe('cambio de contraseña', () => {
  it('exige la contraseña actual y deja de valer la anterior', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({ recuerdos: 0 })
    try {
      const jwt = await loginAdmin(app, env)

      const incorrecta = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/password',
        headers: { authorization: `Bearer ${jwt}` },
        payload: { passwordActual: 'no-es-esta', passwordNueva: 'nueva-clave-2026' }
      })
      expect(incorrecta.statusCode).toBe(401)

      const cambio = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/password',
        headers: { authorization: `Bearer ${jwt}` },
        payload: {
          passwordActual: env.ADMIN_DEMO_PASSWORD,
          passwordNueva: 'nueva-clave-2026'
        }
      })
      expect(cambio.statusCode).toBe(200)

      const conVieja = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: env.ADMIN_DEMO_EMAIL, password: env.ADMIN_DEMO_PASSWORD }
      })
      expect(conVieja.statusCode).toBe(401)

      const conNueva = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: env.ADMIN_DEMO_EMAIL, password: 'nueva-clave-2026' }
      })
      expect(conNueva.statusCode).toBe(200)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
