import { describe, it, expect } from 'vitest'
import { RepositoriosMemoria } from '../src/adapters/repositorios/memoria.js'
import { ServicioAuth, hashToken } from '../src/services/auth.js'

const SECRETO = 'secreto-de-pruebas-1234567890'

describe('caducidad de los enlaces de dispositivo', () => {
  it('crea el enlace con fecha de caducidad y lo acepta mientras vale', async () => {
    const repos = new RepositoriosMemoria()
    const persona = await repos.personas.crear({ nombre: 'Abuela' })
    const auth = new ServicioAuth(repos, SECRETO, 1, 30)

    const { token, expiresAt } = await auth.crearDispositivo(persona.id, 'Móvil')
    expect(expiresAt).not.toBeNull()
    const dias = (expiresAt!.getTime() - Date.now()) / (24 * 3600 * 1000)
    expect(dias).toBeGreaterThan(29.9)
    expect(dias).toBeLessThan(30.1)

    const sesion = await auth.autenticarDispositivo(token)
    expect(sesion.personaId).toBe(persona.id)
  })

  it('rechaza un enlace caducado con el mismo error que uno inválido', async () => {
    const repos = new RepositoriosMemoria()
    const persona = await repos.personas.crear({ nombre: 'Abuela' })
    const auth = new ServicioAuth(repos, SECRETO, 1, 30)

    await repos.dispositivos.crear({
      personaId: persona.id,
      tokenHash: hashToken('enlace-viejo'),
      nombre: 'Móvil antiguo',
      expiresAt: new Date(Date.now() - 1000)
    })

    await expect(auth.autenticarDispositivo('enlace-viejo')).rejects.toMatchObject({
      status: 401
    })
  })

  it('con 0 días el enlace no caduca, como antes', async () => {
    const repos = new RepositoriosMemoria()
    const persona = await repos.personas.crear({ nombre: 'Abuela' })
    const auth = new ServicioAuth(repos, SECRETO, 1, 0)

    const { token, expiresAt } = await auth.crearDispositivo(persona.id, 'Móvil')
    expect(expiresAt).toBeNull()
    const sesion = await auth.autenticarDispositivo(token)
    expect(sesion.personaId).toBe(persona.id)
  })
})
