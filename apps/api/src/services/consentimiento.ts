import type { Repositorios } from '../ports/repositorios.js'
import type { AlcanceConsentimiento } from '../domain/types.js'
import { ErrorAutorizacion, ErrorNoEncontrado } from '../domain/errors.js'

export class ServicioConsentimiento {
  constructor(private readonly repos: Repositorios) {}

  async otorgar(
    personaId: string,
    alcance: AlcanceConsentimiento,
    otorgadoPor: string | null
  ): Promise<{ id: string; version: number }> {
    const persona = await this.repos.personas.obtenerPorId(personaId)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    const version = (await this.repos.consentimientos.contarPorPersona(personaId)) + 1
    const consentimiento = await this.repos.consentimientos.crear({
      personaId,
      version,
      alcance,
      otorgadoEn: new Date(),
      otorgadoPor
    })
    return { id: consentimiento.id, version: consentimiento.version }
  }

  async revocar(id: string, motivo: string | null, revocadoPor: string | null): Promise<void> {
    const actual = await this.repos.consentimientos.obtenerPorId(id)
    if (!actual) throw new ErrorNoEncontrado('El consentimiento no existe.')
    if (actual.estado === 'revocado') return
    await this.repos.consentimientos.revocar(id, motivo, new Date(), revocadoPor)
  }

  async vigente(personaId: string) {
    return this.repos.consentimientos.obtenerVigente(personaId)
  }

  /**
   * Guarda de consentimiento: sin consentimiento activo no se abren sesiones ni
   * se envía texto a la IA. La revocación es inmediata.
   */
  async exigirActivo(personaId: string) {
    const consentimiento = await this.repos.consentimientos.obtenerVigente(personaId)
    if (!consentimiento || !consentimiento.alcance.conversacionIA) {
      throw new ErrorAutorizacion(
        'No hay un consentimiento activo para conversar. La familia puede otorgarlo desde el panel.'
      )
    }
    return consentimiento
  }

  async listar(personaId: string, limit: number, cursor?: string | null) {
    return this.repos.consentimientos.listarPorPersona(personaId, { limit, cursor })
  }
}
