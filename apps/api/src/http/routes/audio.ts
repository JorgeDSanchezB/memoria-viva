import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { ErrorNoEncontrado } from '../../domain/errors.js'
import { identidadDeLaPeticion } from '../plugins/identidad.js'

export async function rutasAudio(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.get('/api/v1/audio/:ref', async (request, reply) => {
    const { ref } = request.params as { ref: string }
    const identidad = await identidadDeLaPeticion(c, request)

    const turno = await c.repos.turnos.obtenerPorAudioRef(ref)
    if (!turno) throw new ErrorNoEncontrado('El audio no existe.')
    if (!identidad.esAdmin) {
      const sesion = await c.repos.sesiones.obtenerPorId(turno.sesionId)
      // Mismo error que si no existiera: así un enlace de dispositivo no puede
      // averiguar qué audios de otras personas existen probando referencias.
      if (!sesion || sesion.personaId !== identidad.personaId) {
        throw new ErrorNoEncontrado('El audio no existe.')
      }
    }
    const bytes = await c.almacen.obtener(ref)
    // Voz de una persona: no se guarda en ninguna caché intermedia.
    return reply
      .type('audio/webm')
      .header('cache-control', 'no-store')
      .send(bytes)
  })
}