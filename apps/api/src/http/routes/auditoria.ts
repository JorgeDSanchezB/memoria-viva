import { z } from 'zod'
import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { exigirAccesoCompleto } from '../plugins/auth.js'
import { paginacionQuerySchema } from '../schemas/index.js'
import { resolverPaginacion, respuestaPagina } from '../util.js'
import { auditoriaDTO } from '../serializers.js'

const consultaAuditoriaSchema = paginacionQuerySchema.extend({
  personaId: z.string().uuid().optional(),
  desde: z.coerce.date().optional()
})

export async function rutasAuditoria(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.get('/api/v1/admin/auditoria', async (request) => {
    exigirAccesoCompleto(request)
    const query = consultaAuditoriaSchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.auditoria.listar({
      limit: paginacion.limit,
      cursor: paginacion.cursor,
      personaId: query.personaId ?? null,
      desde: query.desde ?? null
    })
    return respuestaPagina(pagina, auditoriaDTO)
  })
}
