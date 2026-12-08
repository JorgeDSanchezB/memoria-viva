import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { crearAppDePrueba, loginAdmin, cerrarApp } from './helpers.js'
import type { FastifyInstance } from 'fastify'

describe('consentimiento, exportación y borrado en cascada', () => {
  let app: FastifyInstance
  let contenedor: Awaited<ReturnType<typeof crearAppDePrueba>>['contenedor']
  let jwt: string
  let personaId: string

  beforeAll(async () => {
    const prueba = await crearAppDePrueba({ recuerdos: 5 })
    app = prueba.app
    contenedor = prueba.contenedor
    jwt = await loginAdmin(app, prueba.env)
    const personas = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/personas',
      headers: { authorization: `Bearer ${jwt}` }
    })
    personaId = personas.json().items[0].id
  })

  afterAll(async () => {
    await cerrarApp(app, contenedor)
  })

  it('crea una persona sin consentimiento y bloquea la sesión', async () => {
    const creada = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/personas',
      headers: { authorization: `Bearer ${jwt}` },
      payload: { nombre: 'Persona sin consentimiento' }
    })
    const id = creada.json().id
    const dispositivo = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/personas/${id}/dispositivos`,
      headers: { authorization: `Bearer ${jwt}` },
      payload: { nombre: 'Móvil de prueba' }
    })
    const token = dispositivo.json().token
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/v1/ella/sesiones',
      headers: { authorization: `Bearer ${token}` }
    })
    expect(respuesta.statusCode).toBe(403)
    expect(respuesta.json().code).toBe('autorizacion')
  })

  it('revocar el consentimiento bloquea nuevos turnos', async () => {
    const consentimientos = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/personas/${personaId}/consentimientos`,
      headers: { authorization: `Bearer ${jwt}` }
    })
    const consentimiento = consentimientos.json().items[0]
    const revocado = await app.inject({
      method: 'POST',
      url: `/api/v1/admin/consentimientos/${consentimiento.id}/revocar`,
      headers: { authorization: `Bearer ${jwt}` },
      payload: { motivo: 'Prueba de revocación' }
    })
    expect(revocado.statusCode).toBe(200)
    expect(revocado.json().estado).toBe('revocado')

    const dispositivo = await app.inject({
      method: 'GET',
      url: `/api/v1/ella/sesion`,
      headers: { authorization: `Bearer ${contenedor.env.DEVICE_DEMO_TOKEN}` }
    })
    const sesionId = dispositivo.json().sesion.id
    const turno = await app.inject({
      method: 'POST',
      url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
      headers: { authorization: `Bearer ${contenedor.env.DEVICE_DEMO_TOKEN}` },
      payload: { texto: 'Un turno que no debe procesarse' }
    })
    expect(turno.statusCode).toBe(403)

    const nuevaSesion = await app.inject({
      method: 'POST',
      url: '/api/v1/ella/sesiones',
      headers: { authorization: `Bearer ${contenedor.env.DEVICE_DEMO_TOKEN}` }
    })
    expect(nuevaSesion.statusCode).toBe(403)
  })

  it('exporta todos los datos de la persona', async () => {
    const exportacion = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/personas/${personaId}/exportacion`,
      headers: { authorization: `Bearer ${jwt}` }
    })
    expect(exportacion.statusCode).toBe(200)
    const cuerpo = exportacion.json()
    expect(cuerpo.persona.id).toBe(personaId)
    expect(cuerpo.recuerdos.length).toBeGreaterThanOrEqual(5)
    expect(cuerpo.sesiones.length).toBeGreaterThanOrEqual(1)
    expect(cuerpo.consentimientos.length).toBeGreaterThanOrEqual(1)
  })

  it('no borra sin la confirmación exacta', async () => {
    const respuesta = await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/personas/${personaId}`,
      headers: { authorization: `Bearer ${jwt}` },
      payload: { confirmacion: 'borrar maría' }
    })
    expect(respuesta.statusCode).toBe(422)
  })

  it('borra en cascada con la confirmación exacta', async () => {
    const persona = await contenedor.repos.personas.obtenerPorId(personaId)
    const respuesta = await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/personas/${personaId}`,
      headers: { authorization: `Bearer ${jwt}` },
      payload: { confirmacion: `BORRAR ${persona!.nombre}` }
    })
    expect(respuesta.statusCode).toBe(200)
    expect(respuesta.json().borrado).toBe(true)
    expect(await contenedor.repos.personas.obtenerPorId(personaId)).toBeNull()
    expect(await contenedor.repos.recuerdos.contarPorPersona(personaId)).toBe(0)
    expect(await contenedor.repos.sesiones.contarPorPersona(personaId)).toBe(0)
    expect(await contenedor.repos.consentimientos.contarPorPersona(personaId)).toBe(0)
  })
})
