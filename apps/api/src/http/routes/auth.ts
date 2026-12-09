import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { cambioPasswordSchema, loginSchema, registroSchema } from '../schemas/index.js'
import { exigirAdmin } from '../plugins/auth.js'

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
    async (request) => {
      const datos = loginSchema.parse(request.body)
      const resultado = await contenedor.auth.login(datos.email, datos.password)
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
          max: contenedor.config.limites.seguridad.rateLimitLoginPerMin,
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
    return { actualizado: true }
  })
}
