import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { crearAppDePrueba, loginAdmin, cerrarApp } from './helpers.js'
import type { FastifyInstance } from 'fastify'

describe('contratos HTTP y Problem Details', () => {
  let app: FastifyInstance
  let contenedor: Awaited<ReturnType<typeof crearAppDePrueba>>['contenedor']
  let jwt: string

  beforeAll(async () => {
    const prueba = await crearAppDePrueba()
    app = prueba.app
    contenedor = prueba.contenedor
    jwt = await loginAdmin(app, prueba.env)
  })

  afterAll(async () => {
    await cerrarApp(app, contenedor)
  })

  it('devuelve 404 con application/problem+json', async () => {
    const respuesta = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/recuerdos/00000000-0000-4000-8000-000000000000',
      headers: { authorization: `Bearer ${jwt}` }
    })
    expect(respuesta.statusCode).toBe(404)
    expect(respuesta.headers['content-type']).toContain('application/problem+json')
    expect(respuesta.json().code).toBe('no_encontrado')
  })

  it('devuelve 422 con errores de campo', async () => {
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/personas/00000000-0000-4000-8000-000000000000/recuerdos',
      headers: { authorization: `Bearer ${jwt}` },
      payload: { tipo: '' }
    })
    expect(respuesta.statusCode).toBe(422)
    const cuerpo = respuesta.json()
    expect(cuerpo.errors.length).toBeGreaterThan(0)
    expect(cuerpo.errors[0].path).toBeTruthy()
  })

  it('devuelve 401 sin token', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/admin/personas' })
    expect(respuesta.statusCode).toBe(401)
    expect(respuesta.json().code).toBe('autenticacion')
  })

  it('limita el tamaño de página al máximo configurado', async () => {
    const respuesta = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/personas?limit=1000',
      headers: { authorization: `Bearer ${jwt}` }
    })
    expect(respuesta.statusCode).toBe(200)
    expect(respuesta.json().items.length).toBeLessThanOrEqual(
      contenedor.config.limites.paginacion.limitMaximo
    )
  })

  it('rechaza un cursor mal formado con 422', async () => {
    const personas = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/personas',
      headers: { authorization: `Bearer ${jwt}` }
    })
    const id = personas.json().items[0].id
    const respuesta = await app.inject({
      method: 'GET',
      url: `/api/v1/admin/personas/${id}/recuerdos?cursor=no-es-base64`,
      headers: { authorization: `Bearer ${jwt}` }
    })
    expect(respuesta.statusCode).toBe(422)
  })

  it('aplica rate limiting al login', async () => {
    let ultimo = 0
    for (let i = 0; i < 6; i += 1) {
      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'familia@memoriaviva.local', password: 'familiar-demo-2026' }
      })
      ultimo = respuesta.statusCode
    }
    expect(ultimo).toBe(429)
  })
})
