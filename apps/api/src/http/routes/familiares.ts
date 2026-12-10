import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import { exigirAdmin } from '../plugins/auth.js'
import { familiarCrearSchema, paginacionQuerySchema } from '../schemas/index.js'
import { resolverPaginacion, respuestaPagina } from '../util.js'
import { familiarDTO } from '../serializers.js'

/**
 * Quién tiene acceso al panel. Solo se crean cuentas desde aquí: el alta
 * pública (`/auth/registro`) sigue cerrada en cuanto existe la primera familia.
 */
export async function rutasFamiliares(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.get('/api/v1/admin/familiares', async (request) => {
    exigirAdmin(request)
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.familia.listar(paginacion.limit, paginacion.cursor)
    return respuestaPagina(pagina, familiarDTO)
  })

  app.post('/api/v1/admin/familiares', async (request, reply) => {
    const admin = exigirAdmin(request)
    const datos = familiarCrearSchema.parse(request.body)
    const creado = await c.familia.crear(datos)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'familiar.crear',
        entidad: 'familiar',
        entidadId: creado.familiar.id,
        detalle: { email: creado.familiar.email, rol: creado.familiar.rol }
      }
    )
    // La contraseña temporal se muestra una sola vez: no se puede recuperar.
    return reply.code(201).send({
      familiar: familiarDTO(creado.familiar),
      passwordTemporal: creado.passwordTemporal
    })
  })

  app.delete('/api/v1/admin/familiares/:id', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const borrado = await c.familia.borrar(id, admin.familiarId)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'familiar.borrar',
        entidad: 'familiar',
        entidadId: id,
        detalle: { email: borrado.email, rol: borrado.rol }
      }
    )
    return { borrado: true }
  })
}