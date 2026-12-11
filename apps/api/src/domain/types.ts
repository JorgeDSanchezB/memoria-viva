export type EstadoRecuerdo = 'borrador' | 'listo' | 'requiere_revision' | 'excluido'
export type EstadoSesion = 'activa' | 'cerrada'
export type EstadoConsentimiento = 'activo' | 'revocado'
export type RolTurno = 'usuaria' | 'ia'
export type EstadoTurno = 'recibido' | 'transcribiendo' | 'respondido' | 'requiere_revision'
export type EstadoLibro = 'borrador' | 'generando' | 'listo' | 'error'

export interface IEntity {
  id: string
  createdAt: Date
}

/**
 * Género gramatical de la persona acompañada. `null` = no consta, y entonces
 * las preguntas y los textos usan un trato neutro. No es un dato de perfil:
 * solo sirve para concordar en castellano.
 */
export type GeneroPersona = 'femenino' | 'masculino' | null

export interface Persona extends IEntity {
  nombre: string
  genero: GeneroPersona
  fechaNacimiento: Date | null
  biografia: string | null
  updatedAt: Date
}

export interface Familiar extends IEntity {
  nombre: string
  email: string
  passwordHash: string
  rol: RolFamiliar
  updatedAt: Date
}

/**
 * Roles de la familia. `lector` ve el panel y el libro, pero no cambia nada ni
 * exporta: es la forma de dar acceso a quien solo quiere mirar.
 */
export type RolFamiliar = 'admin' | 'editor' | 'lector'

export interface AlcanceConsentimiento {
  conversacionIA: boolean
  audioAlmacenado: boolean
  exportacionFamiliar: boolean
}

export interface Consentimiento extends IEntity {
  personaId: string
  version: number
  alcance: AlcanceConsentimiento
  estado: EstadoConsentimiento
  otorgadoEn: Date
  otorgadoPor: string | null
  revocadoEn: Date | null
  revocadoPor: string | null
  motivoRevocacion: string | null
}

export interface SesionEntrevista extends IEntity {
  personaId: string
  tokenDispositivoId: string | null
  estado: EstadoSesion
  iniciadaEn: Date
  ultimaActividadEn: Date
  cerradaEn: Date | null
  cierreSugerido: boolean
}

export interface Turno extends IEntity {
  sesionId: string
  rol: RolTurno
  estado: EstadoTurno
  audioRef: string | null
  audioSha256: string | null
  transcripcion: string | null
  texto: string | null
  confianza: number | null
  intentos: number
  errorCodigo: string | null
  procesadoEn: Date | null
}

export interface Recuerdo extends IEntity {
  personaId: string
  sesionId: string | null
  turnoId: string | null
  capituloId: string | null
  tipo: string
  titulo: string
  atributos: Record<string, unknown>
  erroresValidacion: string[]
  esquemaVersion: string
  estado: EstadoRecuerdo
  sensibilidad: 'normal' | 'intimo'
  validadoPor: string | null
  validadoEn: Date | null
  updatedAt: Date
}

export interface Capitulo extends IEntity {
  personaId: string
  numero: number
  titulo: string
  /** Texto narrado del capítulo. Null si aún no se ha redactado. */
  texto: string | null
  estado: 'borrador' | 'listo'
  updatedAt: Date
}

export interface Libro extends IEntity {
  personaId: string
  titulo: string
  estado: EstadoLibro
  version: number
  generadoEn: Date | null
  updatedAt: Date
}

export interface AlertaBienestar extends IEntity {
  personaId: string
  sesionId: string | null
  turnoId: string | null
  nivel: 'cuidado' | 'urgente'
  tipo: string
  mensaje: string
  resueltaEn: Date | null
}

export interface TokenDispositivo extends IEntity {
  personaId: string
  tokenHash: string
  nombre: string
  ultimoUsoEn: Date | null
  revocadoEn: Date | null
  expiresAt: Date | null
}

/**
 * Una acción sensible de la familia, guardada para poder responder después
 * «quién exportó, borró o cambió esto y cuándo». No tiene relación con
 * `Persona` a propósito: el registro sobrevive al borrado de la persona.
 */
export interface RegistroAuditoria extends IEntity {
  familiarId: string | null
  familiarEmail: string | null
  accion: string
  entidad: string
  entidadId: string | null
  personaId: string | null
  detalle: Record<string, unknown> | null
  ip: string | null
}

export interface Pagina<T> {
  items: T[]
  siguienteCursor: string | null
  tieneMas: boolean
}

export interface FiltroPaginacion {
  limit: number
  cursor?: string | null
}

export type ResultadoCreacionRecuerdo = {
  recuerdo: Recuerdo
  validacion: { ok: boolean; errores: string[] }
}
