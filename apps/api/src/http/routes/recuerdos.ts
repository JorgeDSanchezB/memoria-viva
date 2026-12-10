import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { recuerdoActualizarSchema } from '../schemas/index.js'
import { exigirAdmin } from '../plugins/auth.js'
import { recuerdoDTO } from '../serializers.js'
import { ErrorNoEncontrado } from '../../domain/errors.js'

export async function rutasRecuerdos(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.get('/api/v1/admin/recuerdos/:id', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const recuerdo = await c.recuerdos.obtener(id)
    return { recuerdo: recuerdoDTO(recuerdo) }
  })

  app.patch('/api/v1/admin/recuerdos/:id', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const datos = recuerdoActualizarSchema.parse(request.body)
    const resultado = await c.recuerdos.actualizar(id, datos)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'recuerdo.actualizar',
        entidad: 'recuerdo',
        entidadId: id,
        personaId: resultado.recuerdo.personaId,
        detalle: { campos: Object.keys(datos) }
      }
    )
    return { recuerdo: recuerdoDTO(resultado.recuerdo), validacion: resultado.validacion }
  })

  app.post('/api/v1/admin/recuerdos/:id/validar', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const recuerdo = await c.recuerdos.validar(id, admin.familiarId)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'recuerdo.validar',
        entidad: 'recuerdo',
        entidadId: id,
        personaId: recuerdo.personaId
      }
    )
    return { recuerdo: recuerdoDTO(recuerdo) }
  })

  app.delete('/api/v1/admin/recuerdos/:id', async (request, reply) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const recuerdo = await c.recuerdos.obtener(id)
    if (!recuerdo) throw new ErrorNoEncontrado('El recuerdo no existe.')
    await c.recuerdos.borrar(id)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'recuerdo.borrar',
        entidad: 'recuerdo',
        entidadId: id,
        personaId: recuerdo.personaId,
        detalle: { titulo: recuerdo.titulo, tipo: recuerdo.tipo }
      }
    )
    return reply.code(204).send()
  })
}
