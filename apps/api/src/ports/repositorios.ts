import type {
  AlertaBienestar,
  Capitulo,
  Consentimiento,
  EstadoRecuerdo,
  Familiar,
  FiltroPaginacion,
  GeneroPersona,
  Libro,
  Pagina,
  Persona,
  Recuerdo,
  RegistroAuditoria,
  RolFamiliar,
  SesionEntrevista,
  TokenDispositivo,
  Turno
} from '../domain/types.js'

export type {
  AlertaBienestar,
  Capitulo,
  Consentimiento,
  Familiar,
  FiltroPaginacion,
  Libro,
  Pagina,
  Persona,
  Recuerdo,
  RegistroAuditoria,
  RolFamiliar,
  SesionEntrevista,
  TokenDispositivo,
  Turno
} from '../domain/types.js'

export interface FiltroRecuerdos extends FiltroPaginacion {
  personaId: string
  estados?: EstadoRecuerdo[]
  tipo?: string
  capituloId?: string | null
}

export interface DatosPersona {
  nombre: string
  genero?: GeneroPersona
  fechaNacimiento?: Date | null
  biografia?: string | null
}

export interface DatosFamiliar {
  nombre: string
  email: string
  passwordHash: string
  rol: RolFamiliar
}

export interface DatosConsentimiento {
  personaId: string
  version: number
  alcance: Consentimiento['alcance']
  otorgadoEn: Date
  otorgadoPor: string | null
}

export interface DatosSesion {
  personaId: string
  tokenDispositivoId: string | null
}

export interface DatosTurno {
  sesionId: string
  rol: Turno['rol']
  estado: Turno['estado']
  audioRef?: string | null
  audioSha256?: string | null
  transcripcion?: string | null
  texto?: string | null
  confianza?: number | null
  intentos?: number
}

export interface DatosToken {
  personaId: string
  tokenHash: string
  nombre: string
  expiresAt: Date | null
}

export interface DatosAuditoria {
  familiarId?: string | null
  familiarEmail?: string | null
  accion: string
  entidad: string
  entidadId?: string | null
  personaId?: string | null
  detalle?: Record<string, unknown> | null
  ip?: string | null
}

export interface FiltroAuditoria extends FiltroPaginacion {
  personaId?: string | null
  desde?: Date | null
}

export interface RepositorioPersonas {
  crear(datos: DatosPersona): Promise<Persona>
  obtenerPorId(id: string): Promise<Persona | null>
  listar(filtro: FiltroPaginacion): Promise<Pagina<Persona>>
  actualizar(id: string, datos: Partial<DatosPersona>): Promise<Persona | null>
  borrar(id: string): Promise<void>
  contar(): Promise<number>
}

export interface RepositorioFamiliares {
  crear(datos: DatosFamiliar): Promise<Familiar>
  obtenerPorEmail(email: string): Promise<Familiar | null>
  obtenerPorId(id: string): Promise<Familiar | null>
  listar(filtro: FiltroPaginacion): Promise<Pagina<Familiar>>
  contar(): Promise<number>
  contarPorRol(rol: RolFamiliar): Promise<number>
  actualizarPassword(id: string, passwordHash: string): Promise<boolean>
  borrar(id: string): Promise<boolean>
}

export interface RepositorioConsentimientos {
  crear(datos: DatosConsentimiento): Promise<Consentimiento>
  obtenerPorId(id: string): Promise<Consentimiento | null>
  obtenerVigente(personaId: string): Promise<Consentimiento | null>
  listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<Consentimiento>>
  revocar(id: string, motivo: string | null, fecha: Date, revocadoPor: string | null): Promise<Consentimiento | null>
  borrarPorPersona(personaId: string): Promise<void>
  contarPorPersona(personaId: string): Promise<number>
}

export interface RepositorioSesiones {
  crear(datos: DatosSesion): Promise<SesionEntrevista>
  obtenerPorId(id: string): Promise<SesionEntrevista | null>
  obtenerActivaPorPersona(personaId: string): Promise<SesionEntrevista | null>
  listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<SesionEntrevista>>
  cerrar(id: string, fecha: Date, cierreSugerido: boolean): Promise<SesionEntrevista | null>
  sugerirCierre(id: string): Promise<void>
  tocarActividad(id: string, fecha: Date): Promise<void>
  borrarPorPersona(personaId: string): Promise<void>
  contarPorPersona(personaId: string): Promise<number>
}

export interface RepositorioTurnos {
  crear(datos: DatosTurno): Promise<Turno>
  obtenerPorId(id: string): Promise<Turno | null>
  obtenerPorAudioRef(ref: string): Promise<Turno | null>
  listarPorSesion(sesionId: string, filtro: FiltroPaginacion): Promise<Pagina<Turno>>
  listarHistorial(sesionId: string, limite: number): Promise<Turno[]>
  /** Turnos con audio guardado anteriores a una fecha, para la purga. */
  listarConAudioAntesDe(fecha: Date, limite: number): Promise<Turno[]>
  /** Suelta la referencia al audio sin tocar la transcripción. */
  quitarAudio(id: string): Promise<Turno | null>
  actualizar(id: string, campos: Partial<Turno>): Promise<Turno | null>
  borrarPorPersona(personaId: string): Promise<void>
  contarPorSesion(sesionId: string): Promise<number>
  /** Turnos de la persona (solo sus respuestas) desde la fecha indicada. */
  contarPorPersonaDesde(personaId: string, desde: Date): Promise<number>
}

export interface RepositorioRecuerdos {
  crear(recuerdo: Recuerdo): Promise<Recuerdo>
  obtenerPorId(id: string): Promise<Recuerdo | null>
  listar(filtro: FiltroRecuerdos): Promise<Pagina<Recuerdo>>
  listarListos(personaId: string, limite: number): Promise<Recuerdo[]>
  actualizar(id: string, campos: Partial<Recuerdo>): Promise<Recuerdo | null>
  borrar(id: string): Promise<void>
  desvincularCapitulos(personaId: string): Promise<void>
  borrarPorPersona(personaId: string): Promise<void>
  contarPorPersona(personaId: string): Promise<number>
}

export interface RepositorioCapitulos {
  crear(capitulo: Capitulo): Promise<Capitulo>
  listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<Capitulo>>
  actualizar(id: string, campos: Partial<Capitulo>): Promise<Capitulo | null>
  borrarPorPersona(personaId: string): Promise<void>
}

export interface RepositorioLibros {
  crear(libro: Libro): Promise<Libro>
  obtenerPorId(id: string): Promise<Libro | null>
  obtenerUltimoPorPersona(personaId: string): Promise<Libro | null>
  actualizar(id: string, campos: Partial<Libro>): Promise<Libro | null>
  listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<Libro>>
  borrarPorPersona(personaId: string): Promise<void>
}

export interface RepositorioAlertas {
  crear(alerta: AlertaBienestar): Promise<AlertaBienestar>
  listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<AlertaBienestar>>
  resolver(id: string, fecha: Date): Promise<AlertaBienestar | null>
  contarPendientes(personaId: string): Promise<number>
  borrarPorPersona(personaId: string): Promise<void>
}

export interface RepositorioDispositivos {
  crear(datos: DatosToken): Promise<TokenDispositivo>
  buscarPorHash(tokenHash: string): Promise<TokenDispositivo | null>
  listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<TokenDispositivo>>
  revocar(id: string, fecha: Date): Promise<TokenDispositivo | null>
  tocarUso(id: string, fecha: Date): Promise<void>
  borrarPorPersona(personaId: string): Promise<void>
}

export interface RepositorioAuditoria {
  crear(datos: DatosAuditoria): Promise<RegistroAuditoria>
  listar(filtro: FiltroAuditoria): Promise<Pagina<RegistroAuditoria>>
  contar(): Promise<number>
}

export interface Repositorios {
  personas: RepositorioPersonas
  familiares: RepositorioFamiliares
  consentimientos: RepositorioConsentimientos
  sesiones: RepositorioSesiones
  turnos: RepositorioTurnos
  recuerdos: RepositorioRecuerdos
  capitulos: RepositorioCapitulos
  libros: RepositorioLibros
  alertas: RepositorioAlertas
  dispositivos: RepositorioDispositivos
  auditoria: RepositorioAuditoria
}
