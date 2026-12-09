import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServicioAuth, SesionAdmin, SesionDispositivo } from '../../services/auth.js'
import { ErrorAutenticacion } from '../../domain/errors.js'

declare module 'fastify' {
  interface FastifyRequest {
    admin?: SesionAdmin
    dispositivo?: SesionDispositivo
  }
}

function bearer(request: FastifyRequest): string {
  const cabecera = request.headers.authorization
  if (!cabecera?.startsWith('Bearer ')) {
    throw new ErrorAutenticacion('Falta la cabecera de autorización.')
  }
  return cabecera.slice('Bearer '.length).trim()
}

export function registrarAuth(app: FastifyInstance, auth: ServicioAuth): void {
  app.decorateRequest('admin', undefined)
  app.decorateRequest('dispositivo', undefined)

  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api/v1/')) return
    if (request.url.startsWith('/api/v1/auth/login')) return
    if (request.url.startsWith('/api/v1/auth/registro')) return
    if (request.url.startsWith('/api/v1/salud')) return
    if (request.url.startsWith('/api/v1/ella/')) {
      try {
        const token = bearer(request)
        request.dispositivo = await auth.autenticarDispositivo(token)
      } catch (error) {
        if (error instanceof ErrorAutenticacion) {
          return reply.code(error.status).send(problema(error, request))
        }
        throw error
      }
      return
    }
    if (request.url.startsWith('/api/v1/admin/') || request.url.startsWith('/api/v1/auth/')) {
      try {
        request.admin = await auth.verificarJwt(bearer(request))
      } catch (error) {
        if (error instanceof ErrorAutenticacion) {
          return reply.code(error.status).send(problema(error, request))
        }
        throw error
      }
    }
  })
}

function problema(error: ErrorAutenticacion, request: FastifyRequest) {
  return {
    type: `urn:memoria-viva:problem:${error.codigo}`,
    title: 'No autenticado',
    status: error.status,
    detail: error.message,
    instance: request.url,
    code: error.codigo
  }
}

export function exigirAdmin(request: FastifyRequest): SesionAdmin {
  if (!request.admin) throw new ErrorAutenticacion()
  return request.admin
}

export function exigirDispositivo(request: FastifyRequest): SesionDispositivo {
  if (!request.dispositivo) throw new ErrorAutenticacion()
  return request.dispositivo
}

export function respuestaProblem(
  reply: FastifyReply,
  status: number,
  codigo: string,
  titulo: string,
  detalle: string,
  instance: string
) {
  return reply.code(status).type('application/problem+json').send({
    type: `urn:memoria-viva:problem:${codigo}`,
    title: titulo,
    status,
    detail: detalle,
    instance,
    code: codigo
  })
}
