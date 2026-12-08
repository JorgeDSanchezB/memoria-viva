import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { ErrorAutenticacion, ErrorNoEncontrado } from '../../domain/errors.js'

export async function rutasAudio(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.get('/api/v1/audio/:ref', async (request, reply) => {
    const cabecera = request.headers.authorization
    if (!cabecera?.startsWith('Bearer ')) throw new ErrorAutenticacion()
    const token = cabecera.slice(7).trim()
    const { ref } = request.params as { ref: string }

    let esAdmin = false
    let personaId: string | null = null
    try {
      await c.auth.verificarJwt(token)
      esAdmin = true
    } catch {
      const dispositivo = await c.auth.autenticarDispositivo(token)
      personaId = dispositivo.personaId
    }

    const turno = await c.repos.turnos.obtenerPorAudioRef(ref)
    if (!turno) throw new ErrorNoEncontrado('El audio no existe.')
    if (!esAdmin) {
      const sesion = await c.repos.sesiones.obtenerPorId(turno.sesionId)
      if (!sesion || sesion.personaId !== personaId) {
        throw new ErrorAutenticacion('No tienes acceso a este audio.')
      }
    }
    const bytes = await c.almacen.obtener(ref)
    return reply.type('audio/webm').send(bytes)
  })
}
