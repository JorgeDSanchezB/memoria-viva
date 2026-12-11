import type {
  AlertaBienestar,
  Capitulo,
  Consentimiento,
  Familiar,
  Libro,
  Persona,
  Recuerdo,
  RegistroAuditoria,
  SesionEntrevista,
  TokenDispositivo,
  Turno
} from '../domain/types.js'

export function aISO(fecha: Date | null): string | null {
  return fecha ? fecha.toISOString() : null
}

export function personaDTO(persona: Persona) {
  return {
    id: persona.id,
    nombre: persona.nombre,
    genero: persona.genero ?? null,
    fechaNacimiento: aISO(persona.fechaNacimiento),
    createdAt: persona.createdAt.toISOString()
  }
}

export function consentimientoDTO(c: Consentimiento) {
  return {
    id: c.id,
    personaId: c.personaId,
    version: c.version,
    alcance: c.alcance,
    estado: c.estado,
    otorgadoEn: c.otorgadoEn.toISOString(),
    otorgadoPor: c.otorgadoPor,
    revocadoEn: aISO(c.revocadoEn),
    revocadoPor: c.revocadoPor,
    motivoRevocacion: c.motivoRevocacion
  }
}

export function sesionDTO(s: SesionEntrevista) {
  return {
    id: s.id,
    personaId: s.personaId,
    estado: s.estado,
    iniciadaEn: s.iniciadaEn.toISOString(),
    cerradaEn: aISO(s.cerradaEn),
    cierreSugerido: s.cierreSugerido
  }
}

export function turnoDTO(t: Turno, cierreSugerido = false) {
  return {
    id: t.id,
    sesionId: t.sesionId,
    rol: t.rol,
    estado: t.estado,
    transcripcion: t.transcripcion,
    texto: t.texto,
    intentos: t.intentos,
    errorCodigo: t.errorCodigo,
    sugerenciaCierre: cierreSugerido,
    createdAt: t.createdAt.toISOString()
  }
}

export function recuerdoDTO(r: Recuerdo) {
  return {
    id: r.id,
    personaId: r.personaId,
    sesionId: r.sesionId,
    turnoId: r.turnoId,
    capituloId: r.capituloId,
    tipo: r.tipo,
    titulo: r.titulo,
    atributos: r.atributos,
    erroresValidacion: r.erroresValidacion,
    esquemaVersion: r.esquemaVersion,
    estado: r.estado,
    sensibilidad: r.sensibilidad,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString()
  }
}

export function capituloDTO(c: Capitulo) {
  return {
    id: c.id,
    personaId: c.personaId,
    numero: c.numero,
    titulo: c.titulo,
    texto: c.texto,
    estado: c.estado,
    createdAt: c.createdAt.toISOString()
  }
}

export function libroDTO(l: Libro) {
  return {
    id: l.id,
    personaId: l.personaId,
    titulo: l.titulo,
    estado: l.estado,
    version: l.version,
    generadoEn: aISO(l.generadoEn),
    createdAt: l.createdAt.toISOString()
  }
}

export function alertaDTO(a: AlertaBienestar) {
  return {
    id: a.id,
    personaId: a.personaId,
    sesionId: a.sesionId,
    turnoId: a.turnoId,
    nivel: a.nivel,
    tipo: a.tipo,
    mensaje: a.mensaje,
    resueltaEn: aISO(a.resueltaEn),
    createdAt: a.createdAt.toISOString()
  }
}

export function dispositivoDTO(d: TokenDispositivo) {
  return {
    id: d.id,
    personaId: d.personaId,
    nombre: d.nombre,
    ultimoUsoEn: aISO(d.ultimoUsoEn),
    revocadoEn: aISO(d.revocadoEn),
    expiresAt: aISO(d.expiresAt),
    createdAt: d.createdAt.toISOString()
  }
}

export function auditoriaDTO(r: RegistroAuditoria) {
  return {
    id: r.id,
    familiarEmail: r.familiarEmail,
    accion: r.accion,
    entidad: r.entidad,
    entidadId: r.entidadId,
    personaId: r.personaId,
    detalle: r.detalle,
    ip: r.ip,
    createdAt: r.createdAt.toISOString()
  }
}

/** Nunca incluye el hash de la contraseña. */
export function familiarDTO(f: Familiar) {
  return {
    id: f.id,
    nombre: f.nombre,
    email: f.email,
    rol: f.rol,
    createdAt: f.createdAt.toISOString()
  }
}
