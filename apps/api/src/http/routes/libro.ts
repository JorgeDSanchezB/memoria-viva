import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { formatoExportacionSchema } from '../schemas/index.js'
import { exigirAdmin } from '../plugins/auth.js'
import { capituloDTO, libroDTO } from '../serializers.js'

export async function rutasLibro(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.post('/api/v1/admin/personas/:id/libro/generar', async (request, reply) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    await c.repos.personas.obtenerPorId(id)
    await c.cola.encolarGenerarLibro({ personaId: id, libroId: '', intento: 1 })
    return reply.code(202).send({ encolado: true })
  })

  app.get('/api/v1/admin/personas/:id/libro', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const { persona, libro, capitulos } = await c.libro.obtener(id)
    const resumen = await c.datos.resumen(persona.id)
    return {
      libro: libroDTO(libro),
      capitulos: capitulos.map(capituloDTO),
      resumen
    }
  })

  app.get('/api/v1/admin/personas/:id/libro/exportacion', async (request, reply) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const query = request.query as { formato?: string }
    const formato = formatoExportacionSchema.parse(query.formato ?? 'html')
    const resultado = await c.libro.exportar(id, formato)
    return reply
      .code(200)
      .header('content-type', resultado.mimeType)
      .header('content-disposition', `attachment; filename="${resultado.nombreArchivo}"`)
      .send(resultado.buffer)
  })

  app.get('/api/v1/admin/personas/:id/exportacion', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    return c.datos.exportarTodo(id)
  })
}
