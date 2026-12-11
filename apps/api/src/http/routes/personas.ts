import type { FastifyInstance } from 'fastify'
import type { Contenedor } from '../../container.js'
import {
  personaCrearSchema,
  personaActualizarSchema,
  consentimientoSchema,
  revocarSchema,
  paginacionQuerySchema,
  borrarPersonaSchema,
  recuerdoCrearSchema,
  dispositivoCrearSchema
} from '../schemas/index.js'
import { exigirAdmin } from '../plugins/auth.js'
import { resolverPaginacion, respuestaPagina } from '../util.js'
import {
  personaDTO,
  consentimientoDTO,
  sesionDTO,
  recuerdoDTO,
  turnoDTO,
  alertaDTO,
  dispositivoDTO
} from '../serializers.js'
import { ErrorNoEncontrado, ErrorValidacion } from '../../domain/errors.js'

export async function rutasPersonas(app: FastifyInstance, c: Contenedor): Promise<void> {
  app.get('/api/v1/admin/personas', async (request) => {
    exigirAdmin(request)
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.repos.personas.listar(paginacion)
    return respuestaPagina(pagina, personaDTO)
  })

  app.post('/api/v1/admin/personas', async (request, reply) => {
    const admin = exigirAdmin(request)
    const datos = personaCrearSchema.parse(request.body)
    const persona = await c.repos.personas.crear({
      nombre: datos.nombre,
      genero: datos.genero ?? null,
      fechaNacimiento: datos.fechaNacimiento ? new Date(datos.fechaNacimiento) : null,
      biografia: datos.biografia ?? null
    })
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      { accion: 'persona.crear', entidad: 'persona', entidadId: persona.id, personaId: persona.id }
    )
    return reply.code(201).send(personaDTO(persona))
  })

  app.get('/api/v1/admin/personas/:id', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const persona = await c.repos.personas.obtenerPorId(id)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    const resumen = await c.datos.resumen(id)
    return { ...personaDTO(persona), resumen }
  })

  app.patch('/api/v1/admin/personas/:id', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const datos = personaActualizarSchema.parse(request.body)
    const persona = await c.repos.personas.actualizar(id, {
      ...(datos.nombre !== undefined ? { nombre: datos.nombre } : {}),
      ...(datos.genero !== undefined ? { genero: datos.genero } : {}),
      ...(datos.fechaNacimiento !== undefined
        ? { fechaNacimiento: datos.fechaNacimiento ? new Date(datos.fechaNacimiento) : null }
        : {}),
      ...(datos.biografia !== undefined ? { biografia: datos.biografia } : {})
    })
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'persona.actualizar',
        entidad: 'persona',
        entidadId: id,
        personaId: id,
        detalle: { campos: Object.keys(datos) }
      }
    )
    return personaDTO(persona)
  })

  app.delete('/api/v1/admin/personas/:id', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const datos = borrarPersonaSchema.parse(request.body)
    const persona = await c.repos.personas.obtenerPorId(id)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    await c.datos.borrarTodo(id, datos.confirmacion)
    // El registro se escribe después y guarda el nombre: la persona ya no
    // existe, así que el nombre es la única forma de saber a quién se borró.
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'persona.borrar',
        entidad: 'persona',
        entidadId: id,
        personaId: id,
        detalle: { nombre: persona.nombre }
      }
    )
    return { borrado: true }
  })

  app.get('/api/v1/admin/personas/:id/resumen', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    return c.datos.resumen(id)
  })

  app.get('/api/v1/admin/personas/:id/consentimientos', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.consentimiento.listar(id, paginacion.limit, paginacion.cursor)
    return respuestaPagina(pagina, consentimientoDTO)
  })

  app.post('/api/v1/admin/personas/:id/consentimientos', async (request, reply) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const datos = consentimientoSchema.parse(request.body)
    const creado = await c.consentimiento.otorgar(id, datos.alcance, admin.familiarId)
    const completo = await c.repos.consentimientos.obtenerPorId(creado.id)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'consentimiento.otorgar',
        entidad: 'consentimiento',
        entidadId: creado.id,
        personaId: id,
        detalle: { alcance: datos.alcance }
      }
    )
    return reply.code(201).send(consentimientoDTO(completo!))
  })

  app.post('/api/v1/admin/consentimientos/:id/revocar', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const datos = revocarSchema.parse(request.body ?? {})
    await c.consentimiento.revocar(id, datos.motivo ?? null, admin.familiarId)
    const actual = await c.repos.consentimientos.obtenerPorId(id)
    if (!actual) throw new ErrorNoEncontrado('El consentimiento no existe.')
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'consentimiento.revocar',
        entidad: 'consentimiento',
        entidadId: id,
        personaId: actual.personaId
      }
    )
    return consentimientoDTO(actual)
  })

  app.get('/api/v1/admin/personas/:id/sesiones', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.sesiones.listarPorPersona(id, paginacion.limit, paginacion.cursor)
    return respuestaPagina(pagina, sesionDTO)
  })

  app.get('/api/v1/admin/sesiones/:id/turnos', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const sesion = await c.repos.sesiones.obtenerPorId(id)
    if (!sesion) throw new ErrorNoEncontrado('La sesión no existe.')
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.repos.turnos.listarPorSesion(id, paginacion)
    return respuestaPagina(pagina, (turno) => turnoDTO(turno, sesion.cierreSugerido))
  })

  app.get('/api/v1/admin/personas/:id/alertas', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.repos.alertas.listarPorPersona(id, paginacion)
    return respuestaPagina(pagina, alertaDTO)
  })

  app.post('/api/v1/admin/alertas/:id/resolver', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const alerta = await c.repos.alertas.resolver(id, new Date())
    if (!alerta) throw new ErrorNoEncontrado('La alerta no existe.')
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'alerta.resolver',
        entidad: 'alerta',
        entidadId: alerta.id,
        personaId: alerta.personaId
      }
    )
    return alertaDTO(alerta)
  })

  app.get('/api/v1/admin/personas/:id/dispositivos', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.repos.dispositivos.listarPorPersona(id, paginacion)
    return respuestaPagina(pagina, dispositivoDTO)
  })

  app.post('/api/v1/admin/personas/:id/dispositivos', async (request, reply) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const datos = dispositivoCrearSchema.parse(request.body)
    const creado = await c.auth.crearDispositivo(id, datos.nombre)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'dispositivo.crear',
        entidad: 'dispositivo',
        personaId: id,
        detalle: {
          nombre: datos.nombre,
          expiresAt: creado.expiresAt?.toISOString() ?? null
        }
      }
    )
    return reply.code(201).send({
      token: creado.token,
      expiresAt: creado.expiresAt?.toISOString() ?? null
    })
  })

  app.delete('/api/v1/admin/dispositivos/:id', async (request) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const revocado = await c.repos.dispositivos.revocar(id, new Date())
    if (!revocado) throw new ErrorNoEncontrado('El dispositivo no existe.')
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'dispositivo.revocar',
        entidad: 'dispositivo',
        entidadId: id,
        personaId: revocado.personaId
      }
    )
    return dispositivoDTO(revocado)
  })

  app.get('/api/v1/admin/personas/:id/recuerdos', async (request) => {
    exigirAdmin(request)
    const { id } = request.params as { id: string }
    const query = paginacionQuerySchema.parse(request.query)
    const paginacion = resolverPaginacion(query, c.config)
    const pagina = await c.recuerdos.listar({
      personaId: id,
      limit: paginacion.limit,
      cursor: paginacion.cursor,
      estados: query.estado ? [query.estado] : undefined,
      tipo: query.tipo
    })
    return respuestaPagina(pagina, recuerdoDTO)
  })

  app.post('/api/v1/admin/personas/:id/recuerdos', async (request, reply) => {
    const admin = exigirAdmin(request)
    const { id } = request.params as { id: string }
    const datos = recuerdoCrearSchema.parse(request.body)
    const resultado = await c.recuerdos.crear(id, datos)
    await c.auditoria.registrar(
      { familiar: admin, ip: request.ip, log: request.log },
      {
        accion: 'recuerdo.crear',
        entidad: 'recuerdo',
        entidadId: resultado.recuerdo.id,
        personaId: id,
        detalle: { tipo: resultado.recuerdo.tipo, titulo: resultado.recuerdo.titulo }
      }
    )
    return reply.code(201).send({
      recuerdo: recuerdoDTO(resultado.recuerdo),
      validacion: resultado.validacion
    })
  })
}
