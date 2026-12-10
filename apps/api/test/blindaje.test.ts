import { describe, it, expect } from 'vitest'
import { CONFIG_DIR, crearAppDePrueba, cerrarApp, drenarCola, loginAdmin } from './helpers.js'
import { cargarConfiguracion } from '../src/config/index.js'
import { ServicioBloqueoLogin } from '../src/services/bloqueo-login.js'
import { ContadoresMemoria } from '../src/adapters/contadores/memoria.js'
import { topeDeRuta } from '../src/http/plugins/seguridad.js'
import type { Configuracion } from '../src/config/index.js'

/** Configuración con el bloqueo progresivo a medida para la prueba. */
function configConBloqueo(intentos: number, bloqueoMs: number): Configuracion {
  const base = cargarConfiguracion(CONFIG_DIR)
  return {
    ...base,
    limites: {
      ...base.limites,
      seguridad: {
        ...base.limites.seguridad,
        // El límite por minuto se sube para que quien corte sea el bloqueo
        // progresivo y no el contador de ráfaga.
        rateLimitLoginPerMin: 100,
        loginIntentosFallidos: intentos,
        loginBloqueoMs: bloqueoMs
      }
    }
  }
}

const CLAVE_MALA = 'no-es-esta-clave'

describe('cabeceras de seguridad de la API', () => {
  it('endurece todas las respuestas', async () => {
    const { app, contenedor } = await crearAppDePrueba()
    try {
      const respuesta = await app.inject({ method: 'GET', url: '/api/v1/salud' })
      expect(respuesta.headers['content-security-policy']).toContain("default-src 'none'")
      expect(respuesta.headers['x-content-type-options']).toBe('nosniff')
      expect(respuesta.headers['referrer-policy']).toBe('no-referrer')
      expect(respuesta.headers['permissions-policy']).toBe(
        'camera=(), geolocation=(), microphone=()'
      )
      expect(respuesta.headers['x-frame-options']).toBe('DENY')
      expect(String(respuesta.headers['strict-transport-security'])).toContain('max-age=')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})

describe('bloqueo progresivo de inicio de sesión', () => {
  it('bloquea la cuenta tras varios fallos, aunque después llegue la clave buena', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({
      config: configConBloqueo(3, 60000)
    })
    try {
      for (let intento = 0; intento < 3; intento += 1) {
        const fallo = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: { email: env.ADMIN_DEMO_EMAIL, password: CLAVE_MALA },
          remoteAddress: '10.9.9.9'
        })
        expect(fallo.statusCode).toBe(401)
      }

      // Desde otra IP, la cuenta sigue bloqueada.
      const bloqueado = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: env.ADMIN_DEMO_EMAIL, password: env.ADMIN_DEMO_PASSWORD },
        remoteAddress: '10.0.0.1'
      })
      expect(bloqueado.statusCode).toBe(429)
      expect(bloqueado.json().code).toBe('demasiados_intentos')
      expect(Number(bloqueado.headers['retry-after'])).toBeGreaterThan(0)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('bloquea la IP que prueba muchas cuentas distintas', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({
      config: configConBloqueo(3, 60000)
    })
    try {
      for (const correo of ['uno@ejemplo.test', 'dos@ejemplo.test', 'tres@ejemplo.test']) {
        const fallo = await app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: { email: correo, password: CLAVE_MALA },
          remoteAddress: '10.5.5.5'
        })
        expect(fallo.statusCode).toBe(401)
      }
      const bloqueado = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: env.ADMIN_DEMO_EMAIL, password: env.ADMIN_DEMO_PASSWORD },
        remoteAddress: '10.5.5.5'
      })
      expect(bloqueado.statusCode).toBe(429)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('un acceso correcto limpia el contador de esa cuenta', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({
      config: configConBloqueo(3, 60000)
    })
    try {
      // Cada intento sale de una IP distinta para que no se acumule el
      // contador de IP y quede claro qué contador se está probando.
      const intento = (password: string, ip: string) =>
        app.inject({
          method: 'POST',
          url: '/api/v1/auth/login',
          payload: { email: env.ADMIN_DEMO_EMAIL, password },
          remoteAddress: ip
        })

      expect((await intento(CLAVE_MALA, '10.1.0.1')).statusCode).toBe(401)
      expect((await intento(CLAVE_MALA, '10.1.0.2')).statusCode).toBe(401)
      expect((await intento(env.ADMIN_DEMO_PASSWORD, '10.1.0.3')).statusCode).toBe(200)
      // El contador de la cuenta volvió a cero: dos fallos más no bloquean.
      expect((await intento(CLAVE_MALA, '10.1.0.4')).statusCode).toBe(401)
      expect((await intento(CLAVE_MALA, '10.1.0.5')).statusCode).toBe(401)
      expect((await intento(env.ADMIN_DEMO_PASSWORD, '10.1.0.6')).statusCode).toBe(200)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('la ventana caduca y el cero desactiva el bloqueo', async () => {
    let ahora = 1000
    const servicio = new ServicioBloqueoLogin(
      { intentosFallidos: 2, bloqueoMs: 1000, ventanaMs: 5000 },
      new ContadoresMemoria(() => ahora)
    )
    await servicio.registrarFallo('cuenta:a')
    ahora = 1100
    await servicio.registrarFallo('cuenta:a')
    ahora = 1200
    expect((await servicio.estado('cuenta:a')).bloqueado).toBe(true)
    ahora = 5000
    expect((await servicio.estado('cuenta:a')).bloqueado).toBe(false)

    const apagado = new ServicioBloqueoLogin(
      { intentosFallidos: 0, bloqueoMs: 0, ventanaMs: 5000 },
      new ContadoresMemoria(() => ahora)
    )
    await apagado.registrarFallo('cuenta:a')
    await apagado.registrarFallo('cuenta:a')
    expect((await apagado.estado('cuenta:a')).bloqueado).toBe(false)
  })
})

describe('origen de confianza en las peticiones que cambian estado', () => {
  it('rechaza un origen ajeno', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { origin: 'https://sitio-ajeno.example' },
        payload: { email: env.ADMIN_DEMO_EMAIL, password: env.ADMIN_DEMO_PASSWORD }
      })
      expect(respuesta.statusCode).toBe(403)
      expect(respuesta.json().code).toBe('autorizacion')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('acepta el propio anfitrión, el del proxy y las peticiones sin origen', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const cuerpo = { email: env.ADMIN_DEMO_EMAIL, password: env.ADMIN_DEMO_PASSWORD }
      const propio = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { host: 'panel.example', origin: 'https://panel.example' },
        payload: cuerpo
      })
      expect(propio.statusCode).toBe(200)

      // La web detrás de un proxy: el anfitrión público llega en la cabecera.
      const porProxy = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: {
          host: 'api:3001',
          'x-forwarded-host': 'panel.example',
          origin: 'https://panel.example'
        },
        payload: cuerpo
      })
      expect(porProxy.statusCode).toBe(200)

      // Un cliente sin navegador (curl, una tarea interna) no manda origen.
      const sinOrigen = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: cuerpo
      })
      expect(sinOrigen.statusCode).toBe(200)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})

describe('topes de tamaño por ruta', () => {
  it('calcula el tope de cada ruta desde los límites', async () => {
    const { app, contenedor } = await crearAppDePrueba()
    try {
      const { limites } = contenedor.config
      expect(topeDeRuta('/api/v1/auth/login', limites)).toBe(
        limites.seguridad.maxTamanoBodyJson
      )
      expect(topeDeRuta('/api/v1/ella/sesiones/abc/turnos', limites)).toBe(
        limites.audio.maxBytes + limites.seguridad.holguraMultipartBytes
      )
      expect(topeDeRuta('/api/v1/admin/personas/abc/fotos', limites)).toBe(
        limites.fotos.maxBytes + limites.seguridad.holguraMultipartBytes
      )
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('rechaza con 413 un content-length absurdo sin leer el cuerpo', async () => {
    const { app, contenedor } = await crearAppDePrueba()
    try {
      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        headers: { 'content-length': String(200 * 1024 * 1024) }
      })
      expect(respuesta.statusCode).toBe(413)
      expect(respuesta.json().code).toBe('body_demasiado_grande')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})

describe('audio y fotos: sin filtraciones entre personas', () => {
  it('el enlace de una persona no ve el audio de otra ni distingue si existe', async () => {
    const { app, contenedor, env } = await crearAppDePrueba({ recuerdos: 0 })
    try {
      const jwt = await loginAdmin(app, env)

      // Audio de la persona de demostración.
      const sesion = await app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      })
      const turno = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesion.json().sesion.id}/turnos`,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` },
        payload: {
          audioBase64: Buffer.from('RIFF-AUDIO-PRIVADO').toString('base64'),
          mime: 'audio/webm',
          texto: 'Audio privado'
        }
      })
      expect(turno.statusCode).toBe(202)
      await drenarCola(contenedor)

      const personas = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${jwt}` }
      })
      const primera = personas.json().items[0].id
      const exportacion = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${primera}/exportacion`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      const url = exportacion
        .json()
        .sesiones.flatMap((s: { turnos: Array<{ audioUrl: string | null }> }) => s.turnos)
        .find((t: { audioUrl: string | null }) => t.audioUrl !== null)!.audioUrl

      // Otra persona con su propio enlace.
      const otra = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${jwt}` },
        payload: { nombre: 'Otra persona' }
      })
      const enlace = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${otra.json().id}/dispositivos`,
        headers: { authorization: `Bearer ${jwt}` },
        payload: { nombre: 'Móvil de otra persona' }
      })

      const ajeno = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: `Bearer ${enlace.json().token}` }
      })
      const inexistente = await app.inject({
        method: 'GET',
        url: '/api/v1/audio/no-existe.webm',
        headers: { authorization: `Bearer ${enlace.json().token}` }
      })

      // Mismo código y mismo mensaje: no hay forma de saber cuál existe.
      expect(ajeno.statusCode).toBe(404)
      expect(inexistente.statusCode).toBe(404)
      expect(ajeno.json().detail).toBe(inexistente.json().detail)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
