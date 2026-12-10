import { describe, it, expect } from 'vitest'
import { crearAppDePrueba, cerrarApp, loginAdmin, personaIdDePrueba } from './helpers.js'

/**
 * Acceso de solo lectura: la familia puede dar una cuenta que ve el panel y el
 * libro, sin exportar, sin cambiar nada y sin ver el registro de auditoría.
 */
describe('familiares con acceso al panel', () => {
  it('crea un lector, lo deja entrar y le impide cambiar o exportar', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const admin = await loginAdmin(app, env)
      const creado = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/familiares',
        headers: { authorization: `Bearer ${admin}` },
        payload: { nombre: 'Tía Lectora', email: 'tia@memoriaviva.local', rol: 'lector' }
      })
      expect(creado.statusCode).toBe(201)
      const cuerpo = creado.json() as {
        familiar: { rol: string; passwordHash?: string }
        passwordTemporal: string
      }
      expect(cuerpo.familiar.rol).toBe('lector')
      // El hash de la contraseña no sale nunca de la API.
      expect(cuerpo.familiar.passwordHash).toBeUndefined()
      expect(cuerpo.passwordTemporal.length).toBeGreaterThanOrEqual(12)

      // La lista tampoco lo expone.
      const lista = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/familiares',
        headers: { authorization: `Bearer ${admin}` }
      })
      expect(lista.statusCode).toBe(200)
      const items = lista.json().items as Array<Record<string, unknown>>
      expect(items.some((f) => f.rol === 'lector')).toBe(true)
      for (const item of items) expect(item.passwordHash).toBeUndefined()

      // Entra con la contraseña temporal.
      const sesionLector = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'tia@memoriaviva.local', password: cuerpo.passwordTemporal }
      })
      expect(sesionLector.statusCode).toBe(200)
      const tokenLector = sesionLector.json().token as string

      // Puede mirar.
      const personas = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${tokenLector}` }
      })
      expect(personas.statusCode).toBe(200)
      const personaId = await personaIdDePrueba(contenedor)
      for (const ruta of [
        `/api/v1/admin/personas/${personaId}/recuerdos`,
        `/api/v1/admin/personas/${personaId}/libro`
      ]) {
        const lectura = await app.inject({
          method: 'GET',
          url: ruta,
          headers: { authorization: `Bearer ${tokenLector}` }
        })
        // 404 si el libro aún no existe; lo que importa es que no sea 401/403.
        expect([200, 404]).toContain(lectura.statusCode)
      }

      // No puede cambiar nada: la regla vive en un solo sitio.
      const intento = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${tokenLector}` },
        payload: { nombre: 'No debería existir' }
      })
      expect(intento.statusCode).toBe(403)
      expect(intento.json().code).toBe('autorizacion')

      // Ni exportar ni ver la auditoría: son las dos salidas de datos.
      const exportacion = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/exportacion`,
        headers: { authorization: `Bearer ${tokenLector}` }
      })
      expect(exportacion.statusCode).toBe(403)
      const libroExport = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/libro/exportacion?formato=html`,
        headers: { authorization: `Bearer ${tokenLector}` }
      })
      expect(libroExport.statusCode).toBe(403)
      const auditoria = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/auditoria',
        headers: { authorization: `Bearer ${tokenLector}` }
      })
      expect(auditoria.statusCode).toBe(403)

      // Tampoco puede quitar acceso a nadie.
      const borrar = await app.inject({
        method: 'DELETE',
        url: `/api/v1/admin/familiares/${cuerpo.familiar.id}`,
        headers: { authorization: `Bearer ${tokenLector}` }
      })
      expect(borrar.statusCode).toBe(403)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('no te deja quitarte tu propio acceso ni dejar la familia sin administrador', async () => {
    const { app, contenedor, env } = await crearAppDePrueba()
    try {
      const admin = await loginAdmin(app, env)
      const sesion = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/sesion',
        headers: { authorization: `Bearer ${admin}` }
      })
      const familiarId = sesion.json().familiar.familiarId as string

      const aSiMismo = await app.inject({
        method: 'DELETE',
        url: `/api/v1/admin/familiares/${familiarId}`,
        headers: { authorization: `Bearer ${admin}` }
      })
      expect(aSiMismo.statusCode).toBe(422)

      // Solo hay un administrador: el servicio lo rechaza aunque quien borre
      // no sea el propio afectado.
      await expect(contenedor.familia.borrar(familiarId, 'otro-familiar')).rejects.toMatchObject({
        status: 409
      })

      // Con un segundo administrador, quitar el primero sí se permite. Lo hace el
      // segundo, porque nadie puede borrarse a sí mismo.
      const segundo = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/familiares',
        headers: { authorization: `Bearer ${admin}` },
        payload: { nombre: 'Segundo Admin', email: 'segundo@memoriaviva.local', rol: 'admin' }
      })
      expect(segundo.statusCode).toBe(201)
      const acceso = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {
          email: 'segundo@memoriaviva.local',
          password: (segundo.json() as { passwordTemporal: string }).passwordTemporal
        }
      })
      expect(acceso.statusCode).toBe(200)
      const borrado = await app.inject({
        method: 'DELETE',
        url: `/api/v1/admin/familiares/${familiarId}`,
        headers: { authorization: `Bearer ${acceso.json().token as string}` }
      })
      expect(borrado.statusCode).toBe(200)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})