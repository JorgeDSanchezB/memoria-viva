import { randomUUID } from 'node:crypto'
import type {
  AlertaBienestar,
  Capitulo,
  Consentimiento,
  Familiar,
  FiltroAuditoria,
  FiltroPaginacion,
  FiltroRecuerdos,
  Libro,
  Pagina,
  Persona,
  Recuerdo,
  RegistroAuditoria,
  Repositorios,
  RolFamiliar,
  SesionEntrevista,
  TokenDispositivo,
  Turno
} from '../../ports/repositorios.js'
import type {
  DatosAuditoria,
  DatosConsentimiento,
  DatosFamiliar,
  DatosPersona,
  DatosSesion,
  DatosToken,
  DatosTurno
} from '../../ports/repositorios.js'
import { paginarEnMemoria } from '../../domain/paginacion.js'

type ConFechas = { id: string; createdAt: Date }

function filtrarYPaginar<T extends ConFechas>(
  items: Map<string, T>,
  filtro: FiltroPaginacion,
  predicado: (item: T) => boolean
): Pagina<T> {
  return paginarEnMemoria([...items.values()].filter(predicado), filtro)
}

class PersonasMemoria {
  private readonly items = new Map<string, Persona>()

  async crear(datos: DatosPersona): Promise<Persona> {
    const ahora = new Date()
    const persona: Persona = {
      id: randomUUID(),
      nombre: datos.nombre,
      genero: datos.genero ?? null,
      fechaNacimiento: datos.fechaNacimiento ?? null,
      biografia: datos.biografia ?? null,
      createdAt: ahora,
      updatedAt: ahora
    }
    this.items.set(persona.id, persona)
    return persona
  }

  async obtenerPorId(id: string): Promise<Persona | null> {
    return this.items.get(id) ?? null
  }

  async listar(filtro: FiltroPaginacion): Promise<Pagina<Persona>> {
    return paginarEnMemoria([...this.items.values()], filtro)
  }

  async actualizar(id: string, datos: Partial<DatosPersona>): Promise<Persona | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizado: Persona = {
      ...actual,
      ...('nombre' in datos ? { nombre: datos.nombre as string } : {}),
      ...('genero' in datos ? { genero: datos.genero ?? null } : {}),
      ...('fechaNacimiento' in datos ? { fechaNacimiento: datos.fechaNacimiento ?? null } : {}),
      ...('biografia' in datos ? { biografia: datos.biografia ?? null } : {}),
      updatedAt: new Date()
    }
    this.items.set(id, actualizado)
    return actualizado
  }

  async borrar(id: string): Promise<void> {
    this.items.delete(id)
  }

  async contar(): Promise<number> {
    return this.items.size
  }
}

class FamiliaresMemoria {
  private readonly items = new Map<string, Familiar>()

  async crear(datos: DatosFamiliar): Promise<Familiar> {
    const ahora = new Date()
    const familiar: Familiar = {
      id: randomUUID(),
      ...datos,
      createdAt: ahora,
      updatedAt: ahora
    }
    this.items.set(familiar.id, familiar)
    return familiar
  }

  async obtenerPorEmail(email: string): Promise<Familiar | null> {
    return [...this.items.values()].find((f) => f.email.toLowerCase() === email.toLowerCase()) ?? null
  }

  async obtenerPorId(id: string): Promise<Familiar | null> {
    return this.items.get(id) ?? null
  }

  async contar(): Promise<number> {
    return this.items.size
  }

  async contarPorRol(rol: RolFamiliar): Promise<number> {
    return [...this.items.values()].filter((f) => f.rol === rol).length
  }

  async listar(filtro: FiltroPaginacion): Promise<Pagina<Familiar>> {
    return filtrarYPaginar(this.items, filtro, () => true)
  }

  async borrar(id: string): Promise<boolean> {
    return this.items.delete(id)
  }

  async actualizarPassword(id: string, passwordHash: string): Promise<boolean> {
    const actual = this.items.get(id)
    if (!actual) return false
    this.items.set(id, { ...actual, passwordHash, updatedAt: new Date() })
    return true
  }
}

class ConsentimientosMemoria {
  private readonly items = new Map<string, Consentimiento>()

  async crear(datos: DatosConsentimiento): Promise<Consentimiento> {
    const consentimiento: Consentimiento = {
      id: randomUUID(),
      personaId: datos.personaId,
      version: datos.version,
      alcance: { ...datos.alcance },
      estado: 'activo',
      otorgadoEn: datos.otorgadoEn,
      otorgadoPor: datos.otorgadoPor,
      revocadoEn: null,
      revocadoPor: null,
      motivoRevocacion: null,
      createdAt: new Date()
    }
    this.items.set(consentimiento.id, consentimiento)
    return consentimiento
  }

  async obtenerPorId(id: string): Promise<Consentimiento | null> {
    return this.items.get(id) ?? null
  }

  async obtenerVigente(personaId: string): Promise<Consentimiento | null> {
    const vigentes = [...this.items.values()]
      .filter((c) => c.personaId === personaId && c.estado === 'activo')
      .sort((a, b) => b.otorgadoEn.getTime() - a.otorgadoEn.getTime())
    return vigentes[0] ?? null
  }

  async listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<Consentimiento>> {
    return filtrarYPaginar(this.items, filtro, (c) => c.personaId === personaId)
  }

  async revocar(
    id: string,
    motivo: string | null,
    fecha: Date,
    revocadoPor: string | null
  ): Promise<Consentimiento | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizado: Consentimiento = {
      ...actual,
      estado: 'revocado',
      revocadoEn: fecha,
      revocadoPor,
      motivoRevocacion: motivo
    }
    this.items.set(id, actualizado)
    return actualizado
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.personaId === personaId) this.items.delete(id)
    }
  }

  async contarPorPersona(personaId: string): Promise<number> {
    return [...this.items.values()].filter((c) => c.personaId === personaId).length
  }
}

class SesionesMemoria {
  private readonly items = new Map<string, SesionEntrevista>()

  async crear(datos: DatosSesion): Promise<SesionEntrevista> {
    const ahora = new Date()
    const sesion: SesionEntrevista = {
      id: randomUUID(),
      personaId: datos.personaId,
      tokenDispositivoId: datos.tokenDispositivoId,
      estado: 'activa',
      iniciadaEn: ahora,
      ultimaActividadEn: ahora,
      cerradaEn: null,
      cierreSugerido: false,
      createdAt: ahora
    }
    this.items.set(sesion.id, sesion)
    return sesion
  }

  async obtenerPorId(id: string): Promise<SesionEntrevista | null> {
    return this.items.get(id) ?? null
  }

  async obtenerActivaPorPersona(personaId: string): Promise<SesionEntrevista | null> {
    return (
      [...this.items.values()]
        .filter((s) => s.personaId === personaId && s.estado === 'activa')
        .sort((a, b) => b.iniciadaEn.getTime() - a.iniciadaEn.getTime())[0] ?? null
    )
  }

  async listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<SesionEntrevista>> {
    return filtrarYPaginar(this.items, filtro, (s) => s.personaId === personaId)
  }

  async cerrar(id: string, fecha: Date, cierreSugerido: boolean): Promise<SesionEntrevista | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizada: SesionEntrevista = {
      ...actual,
      estado: 'cerrada',
      cerradaEn: fecha,
      cierreSugerido
    }
    this.items.set(id, actualizada)
    return actualizada
  }

  async tocarActividad(id: string, fecha: Date): Promise<void> {
    const actual = this.items.get(id)
    if (!actual) return
    this.items.set(id, { ...actual, ultimaActividadEn: fecha })
  }

  async sugerirCierre(id: string): Promise<void> {
    const actual = this.items.get(id)
    if (!actual) return
    this.items.set(id, { ...actual, cierreSugerido: true })
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.personaId === personaId) this.items.delete(id)
    }
  }

  async contarPorPersona(personaId: string): Promise<number> {
    return [...this.items.values()].filter((s) => s.personaId === personaId).length
  }
}

class TurnosMemoria {
  private readonly items = new Map<string, Turno>()
  private readonly sesiones: SesionesMemoria

  constructor(sesiones: SesionesMemoria) {
    this.sesiones = sesiones
  }

  async crear(datos: DatosTurno): Promise<Turno> {
    const turno: Turno = {
      id: randomUUID(),
      sesionId: datos.sesionId,
      rol: datos.rol,
      estado: datos.estado,
      audioRef: datos.audioRef ?? null,
      audioSha256: datos.audioSha256 ?? null,
      transcripcion: datos.transcripcion ?? null,
      texto: datos.texto ?? null,
      confianza: datos.confianza ?? null,
      intentos: datos.intentos ?? 0,
      errorCodigo: null,
      procesadoEn: null,
      createdAt: new Date()
    }
    this.items.set(turno.id, turno)
    return turno
  }

  async obtenerPorId(id: string): Promise<Turno | null> {
    return this.items.get(id) ?? null
  }

  async obtenerPorAudioRef(ref: string): Promise<Turno | null> {
    return [...this.items.values()].find((t) => t.audioRef === ref) ?? null
  }

  async listarPorSesion(sesionId: string, filtro: FiltroPaginacion): Promise<Pagina<Turno>> {
    return filtrarYPaginar(this.items, filtro, (t) => t.sesionId === sesionId)
  }

  async listarHistorial(sesionId: string, limite: number): Promise<Turno[]> {
    return [...this.items.values()]
      .filter((t) => t.sesionId === sesionId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(-limite)
  }

  async actualizar(id: string, campos: Partial<Turno>): Promise<Turno | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizado: Turno = { ...actual, ...campos }
    this.items.set(id, actualizado)
    return actualizado
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      const sesion = await this.sesiones.obtenerPorId(item.sesionId)
      if (sesion?.personaId === personaId) this.items.delete(id)
    }
  }

  async contarPorSesion(sesionId: string): Promise<number> {
    return [...this.items.values()].filter((t) => t.sesionId === sesionId).length
  }

  async contarPorPersonaDesde(personaId: string, desde: Date): Promise<number> {
    let total = 0
    for (const turno of this.items.values()) {
      if (turno.rol !== 'usuaria' || turno.createdAt < desde) continue
      const sesion = await this.sesiones.obtenerPorId(turno.sesionId)
      if (sesion?.personaId === personaId) total += 1
    }
    return total
  }

  async listarConAudioAntesDe(fecha: Date, limite: number): Promise<Turno[]> {
    return [...this.items.values()]
      .filter((t) => t.audioRef && t.createdAt < fecha)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, limite)
  }

  async quitarAudio(id: string): Promise<Turno | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizado: Turno = { ...actual, audioRef: null, audioSha256: null }
    this.items.set(id, actualizado)
    return actualizado
  }
}

class RecuerdosMemoria {
  private readonly items = new Map<string, Recuerdo>()

  async crear(recuerdo: Recuerdo): Promise<Recuerdo> {
    this.items.set(recuerdo.id, recuerdo)
    return recuerdo
  }

  async obtenerPorId(id: string): Promise<Recuerdo | null> {
    return this.items.get(id) ?? null
  }

  async listar(filtro: FiltroRecuerdos): Promise<Pagina<Recuerdo>> {
    return filtrarYPaginar(
      this.items,
      filtro,
      (r) =>
        r.personaId === filtro.personaId &&
        (!filtro.estados || filtro.estados.includes(r.estado)) &&
        (!filtro.tipo || r.tipo === filtro.tipo) &&
        (filtro.capituloId === undefined || r.capituloId === filtro.capituloId)
    )
  }

  async listarListos(personaId: string, limite: number): Promise<Recuerdo[]> {
    return [...this.items.values()]
      .filter((r) => r.personaId === personaId && r.estado === 'listo')
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, limite)
  }

  async actualizar(id: string, campos: Partial<Recuerdo>): Promise<Recuerdo | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizado: Recuerdo = { ...actual, ...campos, updatedAt: new Date() }
    this.items.set(id, actualizado)
    return actualizado
  }

  async borrar(id: string): Promise<void> {
    this.items.delete(id)
  }

  async desvincularCapitulos(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.personaId === personaId) this.items.set(id, { ...item, capituloId: null })
    }
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.personaId === personaId) this.items.delete(id)
    }
  }

  async contarPorPersona(personaId: string): Promise<number> {
    return [...this.items.values()].filter((r) => r.personaId === personaId).length
  }
}

class CapitulosMemoria {
  private readonly items = new Map<string, Capitulo>()

  async crear(capitulo: Capitulo): Promise<Capitulo> {
    this.items.set(capitulo.id, capitulo)
    return capitulo
  }

  async listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<Capitulo>> {
    const items = [...this.items.values()]
      .filter((c) => c.personaId === personaId)
      .sort((a, b) => a.numero - b.numero)
      .slice(0, filtro.limit)
    return { items, siguienteCursor: null, tieneMas: false }
  }

  async actualizar(id: string, campos: Partial<Capitulo>): Promise<Capitulo | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizado: Capitulo = { ...actual, ...campos, updatedAt: new Date() }
    this.items.set(id, actualizado)
    return actualizado
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.personaId === personaId) this.items.delete(id)
    }
  }
}

class LibrosMemoria {
  private readonly items = new Map<string, Libro>()

  async crear(libro: Libro): Promise<Libro> {
    this.items.set(libro.id, libro)
    return libro
  }

  async obtenerPorId(id: string): Promise<Libro | null> {
    return this.items.get(id) ?? null
  }

  async obtenerUltimoPorPersona(personaId: string): Promise<Libro | null> {
    return (
      [...this.items.values()]
        .filter((l) => l.personaId === personaId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null
    )
  }

  async actualizar(id: string, campos: Partial<Libro>): Promise<Libro | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizado: Libro = { ...actual, ...campos, updatedAt: new Date() }
    this.items.set(id, actualizado)
    return actualizado
  }

  async listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<Libro>> {
    return filtrarYPaginar(this.items, filtro, (l) => l.personaId === personaId)
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.personaId === personaId) this.items.delete(id)
    }
  }
}

class AlertasMemoria {
  private readonly items = new Map<string, AlertaBienestar>()

  async crear(alerta: AlertaBienestar): Promise<AlertaBienestar> {
    this.items.set(alerta.id, alerta)
    return alerta
  }

  async listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<AlertaBienestar>> {
    return filtrarYPaginar(this.items, filtro, (a) => a.personaId === personaId)
  }

  async resolver(id: string, fecha: Date): Promise<AlertaBienestar | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizada: AlertaBienestar = { ...actual, resueltaEn: fecha }
    this.items.set(id, actualizada)
    return actualizada
  }

  async contarPendientes(personaId: string): Promise<number> {
    return [...this.items.values()].filter((a) => a.personaId === personaId && !a.resueltaEn).length
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.personaId === personaId) this.items.delete(id)
    }
  }
}

class DispositivosMemoria {
  private readonly items = new Map<string, TokenDispositivo>()

  async crear(datos: DatosToken): Promise<TokenDispositivo> {
    const token: TokenDispositivo = {
      id: randomUUID(),
      personaId: datos.personaId,
      tokenHash: datos.tokenHash,
      nombre: datos.nombre,
      ultimoUsoEn: null,
      revocadoEn: null,
      expiresAt: datos.expiresAt,
      createdAt: new Date()
    }
    this.items.set(token.id, token)
    return token
  }

  async buscarPorHash(tokenHash: string): Promise<TokenDispositivo | null> {
    return [...this.items.values()].find((t) => t.tokenHash === tokenHash) ?? null
  }

  async listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<TokenDispositivo>> {
    return filtrarYPaginar(this.items, filtro, (t) => t.personaId === personaId)
  }

  async revocar(id: string, fecha: Date): Promise<TokenDispositivo | null> {
    const actual = this.items.get(id)
    if (!actual) return null
    const actualizado: TokenDispositivo = { ...actual, revocadoEn: fecha }
    this.items.set(id, actualizado)
    return actualizado
  }

  async tocarUso(id: string, fecha: Date): Promise<void> {
    const actual = this.items.get(id)
    if (!actual) return
    this.items.set(id, { ...actual, ultimoUsoEn: fecha })
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    for (const [id, item] of this.items) {
      if (item.personaId === personaId) this.items.delete(id)
    }
  }
}

class AuditoriaMemoria {
  private readonly items = new Map<string, RegistroAuditoria>()

  async crear(datos: DatosAuditoria): Promise<RegistroAuditoria> {
    const registro: RegistroAuditoria = {
      id: randomUUID(),
      familiarId: datos.familiarId ?? null,
      familiarEmail: datos.familiarEmail ?? null,
      accion: datos.accion,
      entidad: datos.entidad,
      entidadId: datos.entidadId ?? null,
      personaId: datos.personaId ?? null,
      detalle: datos.detalle ?? null,
      ip: datos.ip ?? null,
      createdAt: new Date()
    }
    this.items.set(registro.id, registro)
    return registro
  }

  async listar(filtro: FiltroAuditoria): Promise<Pagina<RegistroAuditoria>> {
    return filtrarYPaginar(
      this.items,
      filtro,
      (r) =>
        (!filtro.personaId || r.personaId === filtro.personaId) &&
        (!filtro.desde || r.createdAt >= filtro.desde)
    )
  }

  async contar(): Promise<number> {
    return this.items.size
  }
}

export class RepositoriosMemoria implements Repositorios {
  readonly personas: PersonasMemoria
  readonly familiares: FamiliaresMemoria
  readonly consentimientos: ConsentimientosMemoria
  readonly sesiones: SesionesMemoria
  readonly turnos: TurnosMemoria
  readonly recuerdos: RecuerdosMemoria
  readonly capitulos: CapitulosMemoria
  readonly libros: LibrosMemoria
  readonly alertas: AlertasMemoria
  readonly dispositivos: DispositivosMemoria
  readonly auditoria: AuditoriaMemoria

  constructor() {
    this.personas = new PersonasMemoria()
    this.familiares = new FamiliaresMemoria()
    this.consentimientos = new ConsentimientosMemoria()
    this.sesiones = new SesionesMemoria()
    this.turnos = new TurnosMemoria(this.sesiones)
    this.recuerdos = new RecuerdosMemoria()
    this.capitulos = new CapitulosMemoria()
    this.libros = new LibrosMemoria()
    this.alertas = new AlertasMemoria()
    this.dispositivos = new DispositivosMemoria()
    this.auditoria = new AuditoriaMemoria()
  }
}
