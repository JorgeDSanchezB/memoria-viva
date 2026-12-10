import { describe, it, expect } from 'vitest'
import { crearAppDePrueba, cerrarApp } from './helpers.js'
import { hashToken } from '../src/services/auth.js'

/**
 * La sesión del panel y la del móvil viajan en cookies HttpOnly. Estas pruebas
 * usan `inject` con la cabecera `cookie` tal como la mandaría el navegador.
 */
function primeraCookie(cabecera: string | string[] | undefined): string {
  if (!cabecera) throw new Error('La respuesta no trajo cookie.')
  return Array.isArray(cabecera) ? cabecera[0] : cabecera
}

function valorDe(cabecera: string, nombre: string): string {
  const [par] = cabecera.split(';')
  const [clave, valor] = par.split('=')
  expect(clave.trim()).toBe(nombre)
  return decodeURIComponent(valor)
}

describe('sesión por cookie HttpOnly', () => {
  it('el login abre la sesión en una cookie HttpOnly, SameSite=Strict', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const nombre = contenedor.config.limites.seguridad.sesion.cookie
      const login = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: env.ADMIN_DEMO_EMAIL, password: env.ADMIN_DEMO_PASSWORD }
      })
      expect(login.statusCode).toBe(200)
      const cookie = primeraCookie(login.headers['set-cookie'])
      expect(cookie).toContain(`${nombre}=`)
      expect(cookie).toContain('HttpOnly')
      expect(cookie).toContain('SameSite=Strict')
      expect(cookie).toContain('Path=/')
      // Sin HTTPS en pruebas no lleva Secure; en producción va activo.
      expect(cookie).not.toContain('Secure')

      // La cookie sola abre el panel: no hace falta ningún token en el cuerpo.
      const sesion = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/sesion',
        headers: { cookie: `${nombre}=${valorDe(cookie, nombre)}` }
      })
      expect(sesion.statusCode).toBe(200)
      expect(sesion.json().familiar.email).toBe(env.ADMIN_DEMO_EMAIL)
      // Cada uso reemite la cookie: la sesión caduca por inactividad.
      expect(sesion.headers['set-cookie']).toBeTruthy()
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('una petición con cookie exige un origen declarado (CSRF)', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const nombre = contenedor.config.limites.seguridad.sesion.cookie
      const login = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: env.ADMIN_DEMO_EMAIL, password: env.ADMIN_DEMO_PASSWORD }
      })
      const cookie = `${nombre}=${valorDe(primeraCookie(login.headers['set-cookie']), nombre)}`

      // Un formulario de otro sitio no puede añadir cabeceras: si llega una
      // cookie sin origen, se rechaza.
      const sinOrigen = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/personas',
        headers: { cookie },
        payload: { nombre: 'Sin origen' }
      })
      expect(sinOrigen.statusCode).toBe(403)

      const ajeno = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/personas',
        headers: { cookie, origin: 'http://otro-sitio.example' },
        payload: { nombre: 'Origen ajeno' }
      })
      expect(ajeno.statusCode).toBe(403)

      const propio = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/personas',
        headers: { cookie, origin: 'http://localhost' },
        payload: { nombre: 'Persona con origen' }
      })
      expect(propio.statusCode).toBe(201)

      // Con Bearer (cliente de API) no se aplica la regla de origen.
      const bearer = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${login.json().token}` },
        payload: { nombre: 'Cliente de API' }
      })
      expect(bearer.statusCode).toBe(201)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('cerrar sesión borra la cookie', async () => {
    const { app, contenedor } = await crearAppDePrueba()
    try {
      const nombre = contenedor.config.limites.seguridad.sesion.cookie
      const salida = await app.inject({ method: 'POST', url: '/api/v1/auth/logout' })
      expect(salida.statusCode).toBe(200)
      const cookie = primeraCookie(salida.headers['set-cookie'])
      expect(cookie).toContain(`${nombre}=;`)
      expect(cookie).toContain('Max-Age=0')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('el enlace del móvil se canjea por una cookie y deja de ir en la URL', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const nombre = contenedor.config.limites.seguridad.sesion.cookieDispositivo
      const canje = await app.inject({
        method: 'POST',
        url: '/api/v1/ella/enlace',
        headers: { origin: 'http://localhost' },
        payload: { token: env.DEVICE_DEMO_TOKEN }
      })
      expect(canje.statusCode).toBe(200)
      const cookie = primeraCookie(canje.headers['set-cookie'])
      expect(cookie).toContain(`${nombre}=`)
      expect(cookie).toContain('HttpOnly')
      // El enlace de demostración se siembra con caducidad de un año.
      const maxAge = Number(/Max-Age=(\d+)/.exec(cookie)?.[1])
      expect(maxAge).toBeGreaterThan(300 * 24 * 3600)

      const config = await app.inject({
        method: 'GET',
        url: '/api/v1/ella/config',
        headers: { cookie: `${nombre}=${valorDe(cookie, nombre)}` }
      })
      expect(config.statusCode).toBe(200)
      expect(config.json().persona.nombre).toContain('María del Carmen')

      // Sin canje y sin cookie, la conversación no se abre.
      const sinCookie = await app.inject({ method: 'GET', url: '/api/v1/ella/config' })
      expect(sinCookie.statusCode).toBe(401)

      const salida = await app.inject({
        method: 'DELETE',
        url: '/api/v1/ella/enlace',
        headers: { origin: 'http://localhost' }
      })
      expect(salida.statusCode).toBe(200)
      expect(primeraCookie(salida.headers['set-cookie'])).toContain('Max-Age=0')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('un enlace caducado no se puede canjear', async () => {
    const { app, contenedor } = await crearAppDePrueba()
    try {
      const personas = await contenedor.repos.personas.listar({ limit: 1 })
      await contenedor.repos.dispositivos.crear({
        personaId: personas.items[0].id,
        tokenHash: hashToken('enlace-caducado-1234567890'),
        nombre: 'Caducado',
        expiresAt: new Date(Date.now() - 1000)
      })

      const canje = await app.inject({
        method: 'POST',
        url: '/api/v1/ella/enlace',
        headers: { origin: 'http://localhost' },
        payload: { token: 'enlace-caducado-1234567890' }
      })
      expect(canje.statusCode).toBe(401)
      expect(canje.headers['set-cookie']).toBeUndefined()
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})