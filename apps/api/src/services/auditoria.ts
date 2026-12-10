import type { FiltroAuditoria, Pagina, RegistroAuditoria, Repositorios } from '../ports/repositorios.js'
import type { SesionAdmin } from './auth.js'

export interface ContextoAuditoria {
  familiar: SesionAdmin | null
  ip?: string | null
  /** Log del servidor; si falta, el fallo se reporta por consola. */
  log?: { error: (datos: unknown, mensaje: string) => void } | null
}

export interface DatosAccionAuditoria {
  accion: string
  entidad: string
  entidadId?: string | null
  personaId?: string | null
  detalle?: Record<string, unknown> | null
}

/**
 * Deja constancia de las acciones sensibles de la familia: exportar, borrar,
 * cambiar el consentimiento o generar un enlace. No guarda contenido íntimo,
 * solo qué se hizo, sobre qué y quién lo hizo.
 *
 * Un fallo al auditar no revierte la acción (sería peor que se pierda el
 * borrado a medias), pero sí queda en el log del servidor.
 */
export class ServicioAuditoria {
  constructor(private readonly repos: Repositorios) {}

  async registrar(contexto: ContextoAuditoria, datos: DatosAccionAuditoria): Promise<void> {
    try {
      await this.repos.auditoria.crear({
        familiarId: contexto.familiar?.familiarId ?? null,
        familiarEmail: contexto.familiar?.email ?? null,
        accion: datos.accion,
        entidad: datos.entidad,
        entidadId: datos.entidadId ?? null,
        personaId: datos.personaId ?? null,
        detalle: datos.detalle ?? null,
        ip: contexto.ip ?? null
      })
    } catch (error) {
      const mensaje = `No se pudo guardar el registro de auditoría (${datos.accion}).`
      if (contexto.log) contexto.log.error(error, mensaje)
      else console.error(mensaje, error)
    }
  }

  listar(filtro: FiltroAuditoria): Promise<Pagina<RegistroAuditoria>> {
    return this.repos.auditoria.listar(filtro)
  }
}
