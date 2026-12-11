import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Contenedor } from '../../container.js'
import type { EntradaTurno } from '../../services/sesiones.js'
import { paginacionQuerySchema, turnoEntradaSchema } from '../schemas/index.js'
import { exigirDispositivo } from '../plugins/auth.js'
import {
  borrarCookie,
  opcionesCookieDispositivo,
  ponerCookie
} from '../plugins/cookies.js'
import { resolverPaginacion, respuestaPagina } from '../util.js'
import { sesionDTO, turnoDTO } from '../serializers.js'
import { ErrorValidacion } from '../../domain/errors.js'

/** El enlace que llega en `?t=` se cambia una sola vez por una cookie. */
const enlaceSchema = z.object({ token: z.string().min(16).max(512) })

/**
 * Lee un turno enviado como multipart/form-data.
 * Campos: `audio` (archivo), `texto` y `duracionMs` (texto plano).
 * El audio se recibe como binario, sin base64, para no inflar la petición.
 */
async function leerTurnoMultipart(
  request: FastifyRequest,
  c: Contenedor
): Promise<EntradaTurno> {
  const entrada: EntradaTurno = {}
  for await (const parte of request.parts()) {
    if (parte.type === 'file') {
      const bytes = await parte.toBuffer()
      if (parte.fieldname !== 'audio') continue
      if (!c.config.limites.audio.mimePermitidos.includes(parte.mimetype)) {
        throw new ErrorValidacion('El formato de audio no está permitido.')
      }
      entrada.audioBytes = bytes
      entrada.mime = parte.mimetype
      continue
    }
    if (parte.fieldname === 'texto') {
      entrada.texto = String(parte.value)
    } else if (parte.fieldname === 'duracionMs') {
      const valor = Number(parte.value)
      if (Number.isFinite(valor) && valor > 0) entrada.duracionMs = Math.round(valor)
    }
  }
  if (!entrada.audioBytes && !entrada.texto?.trim()) {
    throw new ErrorValidacion('Debes hablar o escribir algo para guardar el turno.')
  }
  return entrada
}

export async function rutasElla(app: FastifyInstance, c: Contenedor): Promise<void> {
  /**
   * Canjea el enlace del móvil (`/ella?t=…`) por una cookie HttpOnly. Así el
   * token deja de estar en la barra de direcciones, en el historial y en
   * cualquier copia de la URL: la página lo borra en cuanto llega.
   */
  app.post(
    '/api/v1/ella/enlace',
    {
      config: {
        rateLimit: {
          max: c.config.limites.seguridad.rateLimitLoginPerMin,
          timeWindow: '1 minute'
        }
      }
    },
    async (request, reply) => {
      const datos = enlaceSchema.parse(request.body)
      const dispositivo = await c.auth.autenticarDispositivo(datos.token)
      ponerCookie(
        reply,
        c.config.limites.seguridad.sesion.cookieDispositivo,
        datos.token,
        opcionesCookieDispositivo(c, dispositivo.expiresAt)
      )
      return {
        persona: {
          id: dispositivo.persona.id,
          nombre: dispositivo.persona.nombre
        },
        expiresAt: dispositivo.expiresAt?.toISOString() ?? null
      }
    }
  )

  /** Desvincula este navegador. El enlace sigue valiendo para otros. */
  app.delete('/api/v1/ella/enlace', async (_request, reply) => {
    const sesion = c.config.limites.seguridad.sesion
    borrarCookie(
      reply,
      sesion.cookieDispositivo,
      opcionesCookieDispositivo(c, null)
    )
    return { desvinculado: true }
  })

  app.get('/api/v1/ella/config', async (request) => {
    const dispositivo = exigirDispositivo(request)
    return {
      persona: { id: dispositivo.persona.id, nombre: dispositivo.persona.nombre },
      esquema: c.config.esquema,
      tipos: c.config.tipos.tipos,
      etapas: c.config.preguntas.etapas.map((e) => ({ id: e.id, titulo: e.titulo })),
      limites: {
        maxDuracionSesionMs: c.config.limites.sesion.maxDuracionMs,
        maxTurnos: c.config.limites.sesion.maxTurnos,
        maxBytesAudio: c.config.limites.audio.maxBytes,
        maxDuracionTurnoMs: c.config.limites.audio.maxDuracionMs
      },
      demo: c.env.IA_MODE === 'demo',
      etapaInicial: c.config.preguntas.etapas[0].id
    }
  })

  app.get('/api/v1/ella/sesion', async (request) => {
    const dispositivo = exigirDispositivo(request)
    const sesion = await c.sesiones.activa(dispositivo.personaId)
    return { sesion: sesion ? sesionDTO(sesion) : null }
  })

  app.post('/api/v1/ella/sesiones', async (request, reply) => {
    const dispositivo = exigirDispositivo(request)
    const sesion = await c.sesiones.crear(dispositivo.personaId, null)
    return reply.code(201).send({ sesion: sesionDTO(sesion) })
  })

  app.get('/api/v1/ella/sesiones/:id/turnos', async (request) => {
    const dispositivo = exigirDispositivo(request)
    const { id } = request.params as { id: string }
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const sesion = await c.sesiones.exigirSesion(dispositivo.personaId, id)
    const pagina = await c.sesiones.listarTurnos(
      dispositivo.personaId,
      id,
      paginacion.limit,
      paginacion.cursor
    )
    return respuestaPagina(pagina, (turno) => turnoDTO(turno, sesion.cierreSugerido))
  })

  app.post(
    '/api/v1/ella/sesiones/:id/turnos',
    {
      config: {
        rateLimit: {
          max: c.config.limites.seguridad.rateLimitTurnosPerMin,
          timeWindow: '1 minute'
        }
      }
    },
    async (request, reply) => {
      const dispositivo = exigirDispositivo(request)
      const { id } = request.params as { id: string }
      const datos = request.isMultipart()
        ? await leerTurnoMultipart(request, c)
        : turnoEntradaSchema.parse(request.body)
      const registrado = await c.sesiones.registrarTurno(dispositivo.personaId, id, datos)
      // La sesión viaja de vuelta porque puede no ser la misma que envió el
      // cliente: si la suya había caducado, el turno entró en una nueva.
      return reply.code(202).send({
        turno: turnoDTO(registrado.turno),
        sesion: sesionDTO(registrado.sesion)
      })
    }
  )

  app.post('/api/v1/ella/sesiones/:id/cerrar', async (request) => {
    const dispositivo = exigirDispositivo(request)
    const { id } = request.params as { id: string }
    const sesion = await c.sesiones.cerrar(dispositivo.personaId, id)
    return { sesion: sesionDTO(sesion) }
  })
}
