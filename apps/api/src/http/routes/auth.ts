import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { cambioPasswordSchema, loginSchema, registroSchema } from '../schemas/index.js'
import { exigirAdmin } from '../plugins/auth.js'
import { ErrorAutenticacion, ErrorDemasiadasPeticiones } from '../../domain/errors.js'

/** Clave de bloqueo por cuenta: el correo no distingue mayúsculas ni espacios. */
function claveCuenta(email: string): string {
  return `cuenta:${email.trim().toLowerCase()}`
}

export async function rutasAuth(app: FastifyInstance, contenedor: Contenedor): Promise<void> {
  const expiraEn = (): string =>
    new Date(Date.now() + contenedor.env.JWT_TTL_HOURS * 3600 * 1000).toISOString()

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
      const datos = registroSchema.parse(request.body)
      const resultado = await contenedor.auth.registrar(
        datos.nombre,
        datos.email,
        datos.password
      )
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
}
