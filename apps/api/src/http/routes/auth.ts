import { timingSafeEqual } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import type { Contenedor } from '../../container.js'
import { cambioPasswordSchema, loginSchema, registroSchema } from '../schemas/index.js'
import { exigirAdmin } from '../plugins/auth.js'
import { borrarCookie, opcionesCookieSesion, ponerCookie } from '../plugins/cookies.js'
import {
  ErrorAutorizacion,
  ErrorAutenticacion,
  ErrorDemasiadasPeticiones
} from '../../domain/errors.js'

/** Comparación en tiempo constante: el token no se filtra por el tiempo. */
function tokensIguales(recibido: string, esperado: string): boolean {
  const a = Buffer.from(recibido)
  const b = Buffer.from(esperado)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/** Clave de bloqueo por cuenta: el correo no distingue mayúsculas ni espacios. */
function claveCuenta(email: string): string {
  return `cuenta:${email.trim().toLowerCase()}`
}

export async function rutasAuth(app: FastifyInstance, contenedor: Contenedor): Promise<void> {
  const expiraEn = (): string =>
    new Date(Date.now() + contenedor.env.JWT_TTL_HOURS * 3600 * 1000).toISOString()

  const cookie = contenedor.config.limites.seguridad.sesion.cookie

  /** La sesión del panel viaja en una cookie HttpOnly, no en el JavaScript. */
  const abrirSesion = (reply: FastifyReply, token: string): void =>
    ponerCookie(reply, cookie, token, opcionesCookieSesion(contenedor))

  app.post(
    '/api/v1/auth/login',
    {
      config: {
        rateLimit: {
          max: contenedor.config.limites.seguridad.rateLimitLoginPerMin,
          timeWindow: '1 minute'
        }
      }
    },
    async (request, reply) => {
      const datos = loginSchema.parse(request.body)
      const cuenta = claveCuenta(datos.email)
      const ip = `ip:${request.ip}`

      // Bloqueo progresivo: además del límite por minuto, se cierra la puerta
      // un rato tras varios fallos seguidos de la misma cuenta o de la misma IP.
      for (const clave of [cuenta, ip]) {
        const estado = await contenedor.bloqueoLogin.estado(clave)
        if (estado.bloqueado) {
          reply.header('retry-after', String(estado.reintentarEnSegundos))
          throw new ErrorDemasiadasPeticiones(
            'Demasiados intentos fallidos. Espera unos minutos antes de volver a probar.',
            estado.reintentarEnSegundos
          )
        }
      }

      let resultado
      try {
        resultado = await contenedor.auth.login(datos.email, datos.password)
      } catch (error) {
        if (error instanceof ErrorAutenticacion) {
          await contenedor.bloqueoLogin.registrarFallo(cuenta)
          await contenedor.bloqueoLogin.registrarFallo(ip)
        }
        throw error
      }
      // Un acceso correcto limpia la cuenta; el contador de la IP sigue su
      // ventana, que es lo que frena a quien prueba muchas cuentas.
      await contenedor.bloqueoLogin.limpiar(cuenta)
      abrirSesion(reply, resultado.token)
      return {
        token: resultado.token,
        familiar: resultado.familiar,
        expiraEn: expiraEn()
      }
    }
  )

  // Alta inicial de la familia. Se cierra sola en cuanto existe un familiar.
  app.post(
    '/api/v1/auth/registro',
    {
      config: {
        rateLimit: {
          max: contenedor.config.limites.seguridad.rateLimitRegistroPerMin,
          timeWindow: '1 minute'
        }
      }
    },
    async (request, reply) => {
      // Con la API expuesta antes del primer arranque, cualquiera podría
      // reclamar la cuenta. El token de primer registro lo impide; una vez
      // existe la familia, el alta se cierra sola igualmente.
      const esperado = contenedor.env.REGISTRO_TOKEN
      if (esperado) {
        const crudo = request.headers['x-registro-token']
        const recibido = Array.isArray(crudo) ? crudo[0] : crudo
        if (typeof recibido !== 'string' || !tokensIguales(recibido, esperado)) {
          throw new ErrorAutorizacion('Falta el token de primer registro.')
        }
      }
      const datos = registroSchema.parse(request.body)
      const resultado = await contenedor.auth.registrar(
        datos.nombre,
        datos.email,
        datos.password
      )
      // La familia recién creada queda con la sesión abierta, como en el login.
      ponerCookie(reply, cookie, resultado.token, opcionesCookieSesion(contenedor))
      return reply.code(201).send({
        token: resultado.token,
        familiar: resultado.familiar,
        expiraEn: expiraEn()
      })
    }
  )

  app.get('/api/v1/auth/sesion', async (request) => {
    const admin = exigirAdmin(request)
    return { familiar: admin }
  })

  app.post('/api/v1/auth/password', async (request) => {
    const admin = exigirAdmin(request)
    const datos = cambioPasswordSchema.parse(request.body)
    await contenedor.auth.cambiarPassword(admin.familiarId, datos.passwordActual, datos.passwordNueva)
    await contenedor.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      { accion: 'password.cambiar', entidad: 'familiar', entidadId: admin.familiarId }
    )
    return { actualizado: true }
  })

  /**
   * Cerrar sesión. Se invalida la cookie en el navegador; el token en sí no se
   * puede revocar (es sin estado), pero deja de viajar y caduca solo.
   */
  app.post('/api/v1/auth/logout', async (_request, reply) => {
    borrarCookie(reply, cookie, opcionesCookieSesion(contenedor))
    return { cerrado: true }
  })
}
