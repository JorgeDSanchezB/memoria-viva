import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { recuerdoActualizarSchema } from '../schemas/index.js'
import { exigirAdmin } from '../plugins/auth.js'
import { recuerdoDTO } from '../serializers.js'

export async function rutasRecuerdos(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.get('/api/v1/admin/recuerdos/:id', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const recuerdo = await c.recuerdos.obtener(id)
    return { recuerdo: recuerdoDTO(recuerdo) }
  })

  app.patch('/api/v1/admin/recuerdos/:id', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const datos = recuerdoActualizarSchema.parse(request.body)
    const resultado = await c.recuerdos.actualizar(id, datos)
    return { recuerdo: recuerdoDTO(resultado.recuerdo), validacion: resultado.validacion }
  })

  app.post('/api/v1/admin/recuerdos/:id/validar', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const recuerdo = await c.recuerdos.validar(id, admin.familiarId)
    return { recuerdo: recuerdoDTO(recuerdo) }
  })

  app.delete('/api/v1/admin/recuerdos/:id', async (request, reply) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    await c.recuerdos.borrar(id)
    return reply.code(204).send()
  })
}
