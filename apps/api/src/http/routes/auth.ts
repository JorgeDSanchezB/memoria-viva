import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { loginSchema } from '../schemas/index.js'
import { exigirAdmin } from '../plugins/auth.js'

export async function rutasAuth(app: FastifyInstance, contenedor: Contenedor): Promise<void> {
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
        expiraEn: new Date(Date.now() + contenedor.env.JWT_TTL_HOURS * 3600 * 1000).toISOString()
      }
    }
  )

  app.get('/api/v1/auth/sesion', async (request) => {
    const admin = exigirAdmin(request)
    return { familiar: admin }
  })
}
