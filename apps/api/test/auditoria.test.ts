import { describe, it, expect } from 'vitest'
import { cerrarApp, crearAppDePrueba, loginAdmin, personaIdDePrueba } from './helpers.js'

describe('registro de auditoría del panel', () => {
  it('guarda quién exportó los datos y sobre qué persona', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const token = await loginAdmin(app, env)
      const personaId = await personaIdDePrueba(contenedor)

      const exportacion = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/exportacion`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(exportacion.statusCode).toBe(200)

      const auditoria = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/auditoria?personaId=${personaId}`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(auditoria.statusCode).toBe(200)
      const registros = auditoria.json().items as Array<Record<string, unknown>>
      const registro = registros.find((r) => r.accion === 'datos.exportar')
      expect(registro).toBeTruthy()
      expect(registro?.familiarEmail).toBe(env.ADMIN_DEMO_EMAIL)
      expect(registro?.personaId).toBe(personaId)
      expect(typeof registro?.createdAt).toBe('string')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('el rastro del borrado sobrevive a la persona borrada', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const token = await loginAdmin(app, env)
      const creada = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${token}` },
        payload: { nombre: 'Persona Auditoría' }
      })
      expect(creada.statusCode).toBe(201)
      const personaId = creada.json().id as string

      const borrada = await app.inject({
        method: 'DELETE',
        url: `/api/v1/admin/personas/${personaId}`,
        headers: { authorization: `Bearer ${token}` },
        payload: { confirmacion: 'BORRAR Persona Auditoría' }
      })
      expect(borrada.statusCode).toBe(200)

      const auditoria = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/auditoria?personaId=${personaId}`,
        headers: { authorization: `Bearer ${token}` }
      })
      const registros = auditoria.json().items as Array<Record<string, unknown>>
      const borrado = registros.find((r) => r.accion === 'persona.borrar')
      expect(borrado).toBeTruthy()
      // El nombre queda en el detalle: sin él no habría forma de saber a quién
      // se borró, porque la persona ya no existe.
      expect((borrado?.detalle as Record<string, unknown>).nombre).toBe('Persona Auditoría')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('exige sesión de familia y pagina con cursor opaco', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const sinSesion = await app.inject({ method: 'GET', url: '/api/v1/admin/auditoria' })
      expect(sinSesion.statusCode).toBe(401)

      const token = await loginAdmin(app, env)
      const personaId = await personaIdDePrueba(contenedor)
      for (let i = 0; i < 3; i += 1) {
        await app.inject({
          method: 'GET',
          url: `/api/v1/admin/personas/${personaId}/exportacion`,
          headers: { authorization: `Bearer ${token}` }
        })
      }

      const primera = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/auditoria?limit=1',
        headers: { authorization: `Bearer ${token}` }
      })
      const cuerpo = primera.json()
      expect(cuerpo.items).toHaveLength(1)
      expect(cuerpo.tieneMas).toBe(true)
      expect(typeof cuerpo.siguienteCursor).toBe('string')

      const segunda = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/auditoria?limit=1&cursor=${encodeURIComponent(cuerpo.siguienteCursor)}`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(segunda.statusCode).toBe(200)
      expect(segunda.json().items[0].id).not.toBe(cuerpo.items[0].id)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
