import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { exigirAdmin } from '../plugins/auth.js'

export async function rutasConfig(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.get('/api/v1/admin/config', async (request) => {
    exigirAdmin(request)
    return {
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
}
