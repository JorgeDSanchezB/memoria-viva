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
      // Mismo error que si no existiera: así un enlace de dispositivo no puede
      // averiguar qué audios de otras personas existen probando referencias.
      if (!sesion || sesion.personaId !== personaId) {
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
