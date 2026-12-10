import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { ErrorAutenticacion, ErrorNoEncontrado, ErrorValidacion } from '../../domain/errors.js'
import { exigirAdmin } from '../plugins/auth.js'
import { mimeDeRef } from '../../adapters/fotos/local.js'

export async function rutasFotos(app: FastifyInstance, c: Contenedor): Promise<void> {
  // Subida de una foto para un recuerdo de la persona. Solo la familia.
  app.post(
    '/api/v1/admin/personas/:id/fotos',
    {
      config: {
        rateLimit: {
          max: c.config.limites.seguridad.rateLimitSubidasPerMin,
          timeWindow: '1 minute'
        }
      }
    },
    async (request, reply) => {
      exigirAdmin(request)
      const { id } = request.params as { id: string }
      const persona = await c.repos.personas.obtenerPorId(id)
      if (!persona) throw new ErrorNoEncontrado('La persona no existe.')

      const archivo = await request.file({
        limits: { fileSize: c.config.limites.fotos.maxBytes, files: 1 }
      })
      if (!archivo) throw new ErrorValidacion('Falta el archivo de la foto.')

      const mime = archivo.mimetype
      if (!c.config.limites.fotos.mimePermitidos.includes(mime)) {
        throw new ErrorValidacion('El formato de la foto no está permitido (JPEG, PNG o WebP).')
      }
      const bytes = await archivo.toBuffer()
      if (bytes.length === 0) throw new ErrorValidacion('La foto está vacía.')
      if (bytes.length > c.config.limites.fotos.maxBytes) {
        throw new ErrorValidacion('La foto supera el tamaño máximo permitido.')
      }

      const guardada = await c.fotos.guardar(persona.id, bytes, mime)
      return reply.code(201).send({
        foto: {
          ref: guardada.ref,
          url: c.fotos.url(guardada.ref),
          bytes: guardada.bytes,
          mime: guardada.mime,
          sha256: guardada.sha256
        }
      })
    }
  )

  // Lectura autorizada. El token puede ir en la cabecera o en `?t=`, porque
  // una etiqueta <img> no puede enviar cabeceras propias.
  app.get('/api/v1/fotos/:personaId/:archivo', async (request, reply) => {
    const { personaId, archivo } = request.params as {
      personaId: string
      archivo: string
    }
    const consulta = request.query as { t?: string }
    const cabecera = request.headers.authorization
    const token = cabecera?.startsWith('Bearer ')
      ? cabecera.slice('Bearer '.length).trim()
      : consulta.t
    if (!token) throw new ErrorAutenticacion()

    let esAdmin = false
    let personaDelToken: string | null = null
    try {
      await c.auth.verificarJwt(token)
      esAdmin = true
    } catch {
      const dispositivo = await c.auth.autenticarDispositivo(token)
      personaDelToken = dispositivo.personaId
    }
    if (!esAdmin && personaDelToken !== personaId) {
      // Mismo error que si no existiera: no se confirma qué fotos hay.
      throw new ErrorNoEncontrado('La foto no existe.')
    }

    let bytes: Buffer
    try {
      bytes = await c.fotos.obtener(`${personaId}/${archivo}`)
    } catch {
      throw new ErrorNoEncontrado('La foto no existe.')
    }
    return reply
      .type(mimeDeRef(archivo))
      .header('cache-control', 'private, max-age=3600')
      .send(bytes)
  })
}
