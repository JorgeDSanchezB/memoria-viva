import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { formatoExportacionSchema } from '../schemas/index.js'
import { exigirAccesoCompleto, exigirAdmin } from '../plugins/auth.js'
import { capituloDTO, libroDTO } from '../serializers.js'
import { ErrorNoEncontrado } from '../../domain/errors.js'

export async function rutasLibro(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.post('/api/v1/admin/personas/:id/libro/generar', async (request, reply) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const persona = await c.repos.personas.obtenerPorId(id)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    await c.cola.encolarGenerarLibro({ personaId: id, libroId: '', intento: 1 })
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      { accion: 'libro.generar', entidad: 'libro', personaId: id }
    )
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
    const admin = exigirAccesoCompleto(request)
    const { id } = request.params as { id: string }
    const query = request.query as { formato?: string }
    const formato = formatoExportacionSchema.parse(query.formato ?? 'html')
    const resultado = await c.libro.exportar(id, formato)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      { accion: 'libro.exportar', entidad: 'libro', personaId: id, detalle: { formato } }
    )
    return reply
      .code(200)
      .header('content-type', resultado.mimeType)
      .header('content-disposition', `attachment; filename="${resultado.nombreArchivo}"`)
      .send(resultado.buffer)
  })

  app.get('/api/v1/admin/personas/:id/exportacion', async (request) => {
    const admin = exigirAccesoCompleto(request)
    const { id } = request.params as { id: string }
    const exportado = await c.datos.exportarTodo(id)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      { accion: 'datos.exportar', entidad: 'persona', entidadId: id, personaId: id }
    )
    return exportado
  })
}
