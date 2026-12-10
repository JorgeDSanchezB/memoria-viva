import Fastify from 'fastify'
import type { FastifyInstance } from 'fastify'
import rateLimit from '@fastify/rate-limit'
import multipart from '@fastify/multipart'
import { ZodError } from 'zod'
import type { Contenedor } from '../container.js'
import { cookieSegura } from '../config/env.js'
import { ErrorDominio } from '../domain/errors.js'
import { registrarAuth } from './plugins/auth.js'
import { registrarSeguridad } from './plugins/seguridad.js'
import { rutasAuth } from './routes/auth.js'
import { rutasPersonas } from './routes/personas.js'
import { rutasRecuerdos } from './routes/recuerdos.js'
import { rutasElla } from './routes/ella.js'
import { rutasLibro } from './routes/libro.js'
import { rutasConfig } from './routes/config.js'
import { rutasAudio } from './routes/audio.js'
import { rutasFotos } from './routes/fotos.js'
import { rutasAuditoria } from './routes/auditoria.js'
import { rutasFamiliares } from './routes/familiares.js'

export async function construirApp(contenedor: Contenedor): Promise<FastifyInstance> {
  const app = Fastify({
    logger: { level: contenedor.env.LOG_LEVEL },
    bodyLimit: contenedor.config.limites.seguridad.maxTamanoBodyJson
  })

  await registrarSeguridad(app, contenedor.config.limites)
  await app.register(rateLimit, {
    global: true,
    max: contenedor.config.limites.seguridad.rateLimitGeneralPerMin,
    timeWindow: '1 minute',
    // Con varias instancias, los límites se cuentan en el mismo Redis que los
    // bloqueos de login en vez de por proceso.
    ...(contenedor.redis ? { redis: contenedor.redis } : {})
  })
  // El audio viaja como multipart binario, no como base64 dentro del JSON:
  // así el límite real de audio (audio.maxBytes) no queda recortado por
  // seguridad.maxTamanoBodyJson, pensado solo para cuerpos JSON.
  await app.register(multipart, {
    limits: {
      fileSize: contenedor.config.limites.audio.maxBytes,
      files: 1,
      fields: 8,
      parts: 12
    },
    throwFileSizeLimit: true
  })

  registrarAuth(app, contenedor.auth, {
    cookieSesion: contenedor.config.limites.seguridad.sesion.cookie,
    cookieDispositivo: contenedor.config.limites.seguridad.sesion.cookieDispositivo,
    secure: cookieSegura(contenedor.env),
    sameSite: contenedor.config.limites.seguridad.sesion.sameSite,
    maxAgeSesionSegundos: contenedor.env.JWT_TTL_HOURS * 3600,
    // La cookie se reemite al usarla: la sesión caduca por inactividad.
    renovarSesion: true
  })

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(422).type('application/problem+json').send({
        type: 'urn:memoria-viva:problem:validacion',
        title: 'Solicitud inválida',
        status: 422,
        detail: 'Revisa los campos enviados.',
        instance: request.url,
        code: 'validacion',
        errors: error.issues.map((i) => ({
          path: i.path.join('.'),
          message: i.message
        }))
      })
    }
    if (error instanceof ErrorDominio) {
      return reply.code(error.status).type('application/problem+json').send({
        type: `urn:memoria-viva:problem:${error.codigo}`,
        title: error.name,
        status: error.status,
        detail: error.message,
        instance: request.url,
        code: error.codigo,
        ...(error.detalles ? { errors: error.detalles } : {})
      })
    }
    // Fastify 5 tipa el error como `unknown`: se estrecha aquí, una sola vez.
    const fallo = error as { statusCode?: number; message?: string }
    const status = typeof fallo.statusCode === 'number' ? fallo.statusCode : 500
    if (status === 429) {
      return reply.code(429).type('application/problem+json').send({
        type: 'urn:memoria-viva:problem:rate_limit',
        title: 'Demasiadas peticiones',
        status: 429,
        detail: 'Espera un momento antes de volver a intentarlo.',
        instance: request.url,
        code: 'rate_limit'
      })
    }
    if (status === 413) {
      return reply.code(413).type('application/problem+json').send({
        type: 'urn:memoria-viva:problem:body demasiado_grande',
        title: 'Solicitud demasiado grande',
        status: 413,
        detail: 'El audio o el texto superan el tamaño permitido.',
        instance: request.url,
        code: 'body_demasiado_grande'
      })
    }
    if (status >= 400 && status < 500) {
      return reply.code(status).type('application/problem+json').send({
        type: 'urn:memoria-viva:problem:peticion',
        title: 'Solicitud no válida',
        status,
        detail: fallo.message ?? 'Solicitud no válida.',
        instance: request.url,
        code: 'peticion'
      })
    }
    request.log.error(error)
    return reply.code(500).type('application/problem+json').send({
      type: 'urn:memoria-viva:problem:interno',
      title: 'Error interno',
      status: 500,
      detail: 'Ha ocurrido un error inesperado. Nada se ha perdido.',
      instance: request.url,
      code: 'interno'
    })
  })

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).type('application/problem+json').send({
      type: 'urn:memoria-viva:problem:no_encontrado',
      title: 'No encontrado',
      status: 404,
      detail: 'El recurso solicitado no existe.',
      instance: request.url,
      code: 'no_encontrado'
    })
  })

  // Sonda de vida: no toca dependencias. Sirve para saber si el proceso está en pie.
  const salud = async (): Promise<Record<string, unknown>> => ({
    estado: 'ok',
    demo: contenedor.env.IA_MODE === 'demo',
    proveedorIA: contenedor.entrevistador.proveedor,
    esquema: contenedor.config.esquema.version,
    repositorios: contenedor.env.REPO_MODE,
    cola: contenedor.env.QUEUE_MODE,
    hora: new Date().toISOString()
  })

  // Sonda de disponibilidad: comprueba que los repositorios responden.
  // Si falla, el orquestador no debe enviar tráfico a esta instancia.
  const disponibilidad = async (
    request: { log: { error: (e: unknown) => void } },
    reply: { code: (n: number) => { send: (b: unknown) => unknown } }
  ) => {
    const comprobaciones: Record<string, string> = {}
    let listo = true
    try {
      await contenedor.repos.personas.contar()
      comprobaciones.repositorios = 'ok'
    } catch (error) {
      request.log.error(error)
      comprobaciones.repositorios = 'error'
      listo = false
    }
    return reply.code(listo ? 200 : 503).send({
      estado: listo ? 'listo' : 'degradado',
      comprobaciones,
      hora: new Date().toISOString()
    })
  }

  app.get('/api/v1/salud', salud)
  app.get('/health', salud)
  app.get('/api/v1/salud/listo', disponibilidad)
  app.get('/ready', disponibilidad)

  await rutasAuth(app, contenedor)
  await rutasPersonas(app, contenedor)
  await rutasRecuerdos(app, contenedor)
  await rutasElla(app, contenedor)
  await rutasLibro(app, contenedor)
  await rutasConfig(app, contenedor)
  await rutasAudio(app, contenedor)
  await rutasFotos(app, contenedor)
  await rutasAuditoria(app, contenedor)
  await rutasFamiliares(app, contenedor)

  return app
}
