import { Prisma, PrismaClient } from '@prisma/client'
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
import type { GeneroPersona } from '../../domain/types.js'
import type {
  DatosAuditoria,
  DatosConsentimiento,
  DatosFamiliar,
  DatosPersona,
  DatosSesion,
  DatosToken,
  DatosTurno
} from '../../ports/repositorios.js'
import { codificarCursor, decodificarCursor } from '../../domain/paginacion.js'
import { ErrorConflicto } from '../../domain/errors.js'

export class PrismaClientRepositorios implements Repositorios {
  private readonly db: PrismaClient
  readonly personas: PersonasPrisma
  readonly familiares: FamiliaresPrisma
  readonly consentimientos: ConsentimientosPrisma
  readonly sesiones: SesionesPrisma
  readonly turnos: TurnosPrisma
  readonly recuerdos: RecuerdosPrisma
  readonly capitulos: CapitulosPrisma
  readonly libros: LibrosPrisma
  readonly alertas: AlertasPrisma
  readonly dispositivos: DispositivosPrisma
  readonly auditoria: AuditoriaPrisma

  constructor(db: PrismaClient) {
    this.db = db
    this.personas = new PersonasPrisma(db)
    this.familiares = new FamiliaresPrisma(db)
    this.consentimientos = new ConsentimientosPrisma(db)
    this.sesiones = new SesionesPrisma(db)
    this.turnos = new TurnosPrisma(db)
    this.recuerdos = new RecuerdosPrisma(db)
    this.capitulos = new CapitulosPrisma(db)
    this.libros = new LibrosPrisma(db)
    this.alertas = new AlertasPrisma(db)
    this.dispositivos = new DispositivosPrisma(db)
    this.auditoria = new AuditoriaPrisma(db)
  }

  async desconectar(): Promise<void> {
    await this.db.$disconnect()
  }
}

/**
 * Filtro de cursor por `createdAt|id`, común a todos los listados. Se declara
 * con la forma mínima (no con el tipo de un modelo concreto) para que sirva a
 * cualquier `WhereInput` de Prisma.
 */
type FiltroCursor = {
  OR?: Array<{ createdAt: { lt: Date } } | { createdAt: Date; id: { lt: string } }>
}

function whereCursor(cursor: string | null | undefined): FiltroCursor {
  if (!cursor) return {}
  const c = decodificarCursor(cursor)
  const fecha = new Date(c.createdAt)
  return {
    OR: [{ createdAt: { lt: fecha } }, { createdAt: fecha, id: { lt: c.id } }]
  }
}

const selectPersona = {
  id: true,
  nombre: true,
  genero: true,
  fechaNacimiento: true,
  biografia: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.PersonaSelect

type PersonaFila = Prisma.PersonaGetPayload<{ select: typeof selectPersona }>

/** La columna es texto libre; el dominio solo admite dos valores o ninguno. */
function generoDe(valor: string | null): GeneroPersona {
  return valor === 'femenino' || valor === 'masculino' ? valor : null
}

function aPersona(fila: PersonaFila): Persona {
  return { ...fila, genero: generoDe(fila.genero) }
}

const selectConsentimiento = {
  id: true,
  personaId: true,
  version: true,
  alcance: true,
  estado: true,
  otorgadoEn: true,
  otorgadoPor: true,
  revocadoEn: true,
  revocadoPor: true,
  motivoRevocacion: true,
  createdAt: true
} satisfies Prisma.ConsentimientoSelect

const selectSesion = {
  id: true,
  personaId: true,
  tokenDispositivoId: true,
  estado: true,
  iniciadaEn: true,
  ultimaActividadEn: true,
  cerradaEn: true,
  cierreSugerido: true,
  createdAt: true
} satisfies Prisma.SesionEntrevistaSelect

const selectTurno = {
  id: true,
  sesionId: true,
  rol: true,
  estado: true,
  audioRef: true,
  audioSha256: true,
  transcripcion: true,
  texto: true,
  confianza: true,
  intentos: true,
  errorCodigo: true,
  procesadoEn: true,
  createdAt: true
} satisfies Prisma.TurnoSelect

const selectRecuerdo = {
  id: true,
  personaId: true,
  sesionId: true,
  turnoId: true,
  capituloId: true,
  tipo: true,
  titulo: true,
  atributos: true,
  erroresValidacion: true,
  esquemaVersion: true,
  estado: true,
  sensibilidad: true,
  validadoPor: true,
  validadoEn: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.RecuerdoSelect

const selectCapitulo = {
  id: true,
  personaId: true,
  numero: true,
  titulo: true,
  texto: true,
  estado: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.CapituloSelect

const selectLibro = {
  id: true,
  personaId: true,
  titulo: true,
  estado: true,
  version: true,
  generadoEn: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.LibroSelect

const selectAlerta = {
  id: true,
  personaId: true,
  sesionId: true,
  turnoId: true,
  nivel: true,
  tipo: true,
  mensaje: true,
  resueltaEn: true,
  createdAt: true
} satisfies Prisma.AlertaBienestarSelect

const selectToken = {
  id: true,
  personaId: true,
  tokenHash: true,
  nombre: true,
  ultimoUsoEn: true,
  revocadoEn: true,
  expiresAt: true,
  createdAt: true
} satisfies Prisma.TokenDispositivoSelect

class PersonasPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(datos: DatosPersona): Promise<Persona> {
    const fila = await this.db.persona.create({
      data: {
        nombre: datos.nombre,
        genero: datos.genero ?? null,
        fechaNacimiento: datos.fechaNacimiento ?? null,
        biografia: datos.biografia ?? null
      },
      select: selectPersona
    })
    return aPersona(fila)
  }

  async obtenerPorId(id: string): Promise<Persona | null> {
    const fila = await this.db.persona.findUnique({ where: { id }, select: selectPersona })
    return fila ? aPersona(fila) : null
  }

  async listar(filtro: FiltroPaginacion): Promise<Pagina<Persona>> {
    const filas = await this.db.persona.findMany({
      where: whereCursor(filtro.cursor),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectPersona
    })
    const pagina = aPagina(filas, filtro.limit)
    return { ...pagina, items: pagina.items.map(aPersona) }
  }

  async actualizar(id: string, datos: Partial<DatosPersona>): Promise<Persona | null> {
    try {
      const fila = await this.db.persona.update({
        where: { id },
        data: {
          ...(datos.nombre !== undefined ? { nombre: datos.nombre } : {}),
          ...(datos.genero !== undefined ? { genero: datos.genero } : {}),
          ...(datos.fechaNacimiento !== undefined
            ? { fechaNacimiento: datos.fechaNacimiento }
            : {}),
          ...(datos.biografia !== undefined ? { biografia: datos.biografia } : {})
        },
        select: selectPersona
      })
      return aPersona(fila)
    } catch {
      return null
    }
  }

  async borrar(id: string): Promise<void> {
    await this.db.persona.deleteMany({ where: { id } })
  }

  async contar(): Promise<number> {
    return this.db.persona.count()
  }
}

const selectFamiliar = {
  id: true,
  nombre: true,
  email: true,
  passwordHash: true,
  rol: true,
  createdAt: true,
  updatedAt: true
} satisfies Prisma.FamiliarSelect

class FamiliaresPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(datos: DatosFamiliar): Promise<Familiar> {
    return this.db.familiar.create({
      data: {
        nombre: datos.nombre,
        email: datos.email.toLowerCase(),
        passwordHash: datos.passwordHash,
        rol: datos.rol
      }
    })
  }

  async obtenerPorEmail(email: string): Promise<Familiar | null> {
    return this.db.familiar.findUnique({ where: { email: email.toLowerCase() } })
  }

  async obtenerPorId(id: string): Promise<Familiar | null> {
    return this.db.familiar.findUnique({ where: { id } })
  }

  async contar(): Promise<number> {
    return this.db.familiar.count()
  }

  async contarPorRol(rol: RolFamiliar): Promise<number> {
    return this.db.familiar.count({ where: { rol } })
  }

  async listar(filtro: FiltroPaginacion): Promise<Pagina<Familiar>> {
    const filas = await this.db.familiar.findMany({
      where: whereCursor(filtro.cursor),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectFamiliar
    })
    return aPagina(filas, filtro.limit)
  }

  async borrar(id: string): Promise<boolean> {
    try {
      await this.db.familiar.delete({ where: { id } })
      return true
    } catch {
      return false
    }
  }

  async actualizarPassword(id: string, passwordHash: string): Promise<boolean> {
    try {
      await this.db.familiar.update({ where: { id }, data: { passwordHash } })
      return true
    } catch {
      return false
    }
  }
}

class ConsentimientosPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(datos: DatosConsentimiento): Promise<Consentimiento> {
    return this.db.consentimiento.create({
      data: {
        personaId: datos.personaId,
        version: datos.version,
        alcance: datos.alcance as unknown as Prisma.InputJsonValue,
        estado: 'activo',
        otorgadoEn: datos.otorgadoEn,
        otorgadoPor: datos.otorgadoPor
      },
      select: selectConsentimiento
    }) as unknown as Consentimiento
  }

  async obtenerPorId(id: string): Promise<Consentimiento | null> {
    return this.db.consentimiento.findUnique({
      where: { id },
      select: selectConsentimiento
    }) as unknown as Promise<Consentimiento | null>
  }

  async obtenerVigente(personaId: string): Promise<Consentimiento | null> {
    return this.db.consentimiento.findFirst({
      where: { personaId, estado: 'activo', revocadoEn: null },
      orderBy: { otorgadoEn: 'desc' },
      select: selectConsentimiento
    }) as unknown as Promise<Consentimiento | null>
  }

  async listarPorPersona(
    personaId: string,
    filtro: FiltroPaginacion
  ): Promise<Pagina<Consentimiento>> {
    const where: Prisma.ConsentimientoWhereInput = {
      personaId,
      ...(filtro.cursor
        ? {
            AND: [
              {
                OR: [
                  { otorgadoEn: { lt: new Date(decodificarCursor(filtro.cursor).createdAt) } },
                  {
                    otorgadoEn: new Date(decodificarCursor(filtro.cursor).createdAt),
                    id: { lt: decodificarCursor(filtro.cursor).id }
                  }
                ]
              }
            ]
          }
        : {})
    }
    const filas = await this.db.consentimiento.findMany({
      where,
      orderBy: [{ otorgadoEn: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectConsentimiento
    })
    return aPagina(filas.map((f) => como<Consentimiento>(f)), filtro.limit)
  }

  async revocar(
    id: string,
    motivo: string | null,
    fecha: Date,
    revocadoPor: string | null
  ): Promise<Consentimiento | null> {
    try {
      return await this.db.consentimiento.update({
        where: { id },
        data: {
          estado: 'revocado',
          revocadoEn: fecha,
          revocadoPor,
          motivoRevocacion: motivo
        },
        select: selectConsentimiento
      }) as unknown as Consentimiento
    } catch {
      return null
    }
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    await this.db.consentimiento.deleteMany({ where: { personaId } })
  }

  async contarPorPersona(personaId: string): Promise<number> {
    return this.db.consentimiento.count({ where: { personaId } })
  }
}

class SesionesPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(datos: DatosSesion): Promise<SesionEntrevista> {
    const ahora = new Date()
    return this.db.sesionEntrevista.create({
      data: {
        personaId: datos.personaId,
        tokenDispositivoId: datos.tokenDispositivoId,
        estado: 'activa',
        iniciadaEn: ahora,
        ultimaActividadEn: ahora
      },
      select: selectSesion
    })
  }

  async obtenerPorId(id: string): Promise<SesionEntrevista | null> {
    return this.db.sesionEntrevista.findUnique({ where: { id }, select: selectSesion })
  }

  async obtenerActivaPorPersona(personaId: string): Promise<SesionEntrevista | null> {
    return this.db.sesionEntrevista.findFirst({
      where: { personaId, estado: 'activa' },
      orderBy: { iniciadaEn: 'desc' },
      select: selectSesion
    })
  }

  async listarPorPersona(
    personaId: string,
    filtro: FiltroPaginacion
  ): Promise<Pagina<SesionEntrevista>> {
    const where: Prisma.SesionEntrevistaWhereInput = {
      personaId,
      ...(filtro.cursor
        ? {
            AND: [
              {
                OR: [
                  { iniciadaEn: { lt: new Date(decodificarCursor(filtro.cursor).createdAt) } },
                  {
                    iniciadaEn: new Date(decodificarCursor(filtro.cursor).createdAt),
                    id: { lt: decodificarCursor(filtro.cursor).id }
                  }
                ]
              }
            ]
          }
        : {})
    }
    const filas = await this.db.sesionEntrevista.findMany({
      where,
      orderBy: [{ iniciadaEn: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectSesion
    })
    return aPagina(filas, filtro.limit)
  }

  async cerrar(
    id: string,
    fecha: Date,
    cierreSugerido: boolean
  ): Promise<SesionEntrevista | null> {
    try {
      return await this.db.sesionEntrevista.update({
        where: { id },
        data: { estado: 'cerrada', cerradaEn: fecha, cierreSugerido },
        select: selectSesion
      })
    } catch {
      return null
    }
  }

  async tocarActividad(id: string, fecha: Date): Promise<void> {
    await this.db.sesionEntrevista.updateMany({
      where: { id },
      data: { ultimaActividadEn: fecha }
    })
  }

  async sugerirCierre(id: string): Promise<void> {
    await this.db.sesionEntrevista.updateMany({
      where: { id },
      data: { cierreSugerido: true }
    })
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    await this.db.sesionEntrevista.deleteMany({ where: { personaId } })
  }

  async contarPorPersona(personaId: string): Promise<number> {
    return this.db.sesionEntrevista.count({ where: { personaId } })
  }
}

class TurnosPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(datos: DatosTurno): Promise<Turno> {
    return this.db.turno.create({
      data: {
        sesionId: datos.sesionId,
        rol: datos.rol,
        estado: datos.estado,
        audioRef: datos.audioRef ?? null,
        audioSha256: datos.audioSha256 ?? null,
        transcripcion: datos.transcripcion ?? null,
        texto: datos.texto ?? null,
        confianza: datos.confianza ?? null,
        intentos: datos.intentos ?? 0
      },
      select: selectTurno
    })
  }

  async obtenerPorId(id: string): Promise<Turno | null> {
    return this.db.turno.findUnique({ where: { id }, select: selectTurno })
  }

  async obtenerPorAudioRef(ref: string): Promise<Turno | null> {
    return this.db.turno.findFirst({ where: { audioRef: ref }, select: selectTurno })
  }

  async listarPorSesion(sesionId: string, filtro: FiltroPaginacion): Promise<Pagina<Turno>> {
    const where: Prisma.TurnoWhereInput = {
      sesionId,
      ...(filtro.cursor
        ? {
            AND: [
              {
                OR: [
                  { createdAt: { lt: new Date(decodificarCursor(filtro.cursor).createdAt) } },
                  {
                    createdAt: new Date(decodificarCursor(filtro.cursor).createdAt),
                    id: { lt: decodificarCursor(filtro.cursor).id }
                  }
                ]
              }
            ]
          }
        : {})
    }
    const filas = await this.db.turno.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectTurno
    })
    return aPagina(filas, filtro.limit)
  }

  async listarHistorial(sesionId: string, limite: number): Promise<Turno[]> {
    return this.db.turno.findMany({
      where: { sesionId },
      orderBy: { createdAt: 'asc' },
      take: limite,
      select: selectTurno
    })
  }

  async listarConAudioAntesDe(fecha: Date, limite: number): Promise<Turno[]> {
    return this.db.turno.findMany({
      where: { audioRef: { not: null }, createdAt: { lt: fecha } },
      orderBy: { createdAt: 'asc' },
      take: limite,
      select: selectTurno
    })
  }

  async quitarAudio(id: string): Promise<Turno | null> {
    try {
      return await this.db.turno.update({
        where: { id },
        data: { audioRef: null, audioSha256: null },
        select: selectTurno
      })
    } catch {
      return null
    }
  }

  async actualizar(id: string, campos: Partial<Turno>): Promise<Turno | null> {
    try {
      return await this.db.turno.update({
        where: { id },
        data: {
          ...(campos.estado !== undefined ? { estado: campos.estado } : {}),
          ...(campos.transcripcion !== undefined
            ? { transcripcion: campos.transcripcion }
            : {}),
          ...(campos.texto !== undefined ? { texto: campos.texto } : {}),
          ...(campos.confianza !== undefined ? { confianza: campos.confianza } : {}),
          ...(campos.intentos !== undefined ? { intentos: campos.intentos } : {}),
          ...(campos.errorCodigo !== undefined ? { errorCodigo: campos.errorCodigo } : {}),
          ...(campos.procesadoEn !== undefined ? { procesadoEn: campos.procesadoEn } : {})
        },
        select: selectTurno
      })
    } catch {
      return null
    }
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    await this.db.turno.deleteMany({ where: { sesion: { personaId } } })
  }

  async contarPorSesion(sesionId: string): Promise<number> {
    return this.db.turno.count({ where: { sesionId } })
  }

  async contarPorPersonaDesde(personaId: string, desde: Date): Promise<number> {
    return this.db.turno.count({
      where: { rol: 'usuaria', createdAt: { gte: desde }, sesion: { personaId } }
    })
  }
}

class RecuerdosPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(recuerdo: Recuerdo): Promise<Recuerdo> {
    return this.db.recuerdo.create({
      data: {
        id: recuerdo.id,
        personaId: recuerdo.personaId,
        sesionId: recuerdo.sesionId,
        turnoId: recuerdo.turnoId,
        capituloId: recuerdo.capituloId,
        tipo: recuerdo.tipo,
        titulo: recuerdo.titulo,
        atributos: recuerdo.atributos as unknown as Prisma.InputJsonValue,
        erroresValidacion: recuerdo.erroresValidacion as unknown as Prisma.InputJsonValue,
        esquemaVersion: recuerdo.esquemaVersion,
        estado: recuerdo.estado,
        sensibilidad: recuerdo.sensibilidad,
        createdAt: recuerdo.createdAt,
        updatedAt: recuerdo.updatedAt
      },
      select: selectRecuerdo
    }) as unknown as Recuerdo
  }

  async obtenerPorId(id: string): Promise<Recuerdo | null> {
    return this.db.recuerdo.findUnique({
      where: { id },
      select: selectRecuerdo
    }) as unknown as Promise<Recuerdo | null>
  }

  async listar(filtro: FiltroRecuerdos): Promise<Pagina<Recuerdo>> {
    const where: Prisma.RecuerdoWhereInput = {
      personaId: filtro.personaId,
      ...(filtro.estados ? { estado: { in: filtro.estados } } : {}),
      ...(filtro.tipo ? { tipo: filtro.tipo } : {}),
      ...(filtro.capituloId !== undefined ? { capituloId: filtro.capituloId } : {}),
      ...(filtro.cursor
        ? {
            AND: [
              {
                OR: [
                  { createdAt: { lt: new Date(decodificarCursor(filtro.cursor).createdAt) } },
                  {
                    createdAt: new Date(decodificarCursor(filtro.cursor).createdAt),
                    id: { lt: decodificarCursor(filtro.cursor).id }
                  }
                ]
              }
            ]
          }
        : {})
    }
    const filas = await this.db.recuerdo.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectRecuerdo
    })
    return aPagina(filas.map((f) => como<Recuerdo>(f)), filtro.limit)
  }

  async listarListos(personaId: string, limite: number): Promise<Recuerdo[]> {
    return this.db.recuerdo.findMany({
      where: { personaId, estado: 'listo' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limite,
      select: selectRecuerdo
    }) as unknown as Recuerdo[]
  }

  async actualizar(id: string, campos: Partial<Recuerdo>): Promise<Recuerdo | null> {
    try {
      return await this.db.recuerdo.update({
        where: { id },
        data: {
          ...(campos.tipo !== undefined ? { tipo: campos.tipo } : {}),
          ...(campos.titulo !== undefined ? { titulo: campos.titulo } : {}),
          ...(campos.atributos !== undefined
            ? { atributos: campos.atributos as unknown as Prisma.InputJsonValue }
            : {}),
          ...(campos.erroresValidacion !== undefined
            ? {
                erroresValidacion: campos.erroresValidacion as unknown as Prisma.InputJsonValue
              }
            : {}),
          ...(campos.esquemaVersion !== undefined
            ? { esquemaVersion: campos.esquemaVersion }
            : {}),
          ...(campos.estado !== undefined ? { estado: campos.estado } : {}),
          ...(campos.sensibilidad !== undefined ? { sensibilidad: campos.sensibilidad } : {}),
          ...(campos.capituloId !== undefined ? { capituloId: campos.capituloId } : {}),
          ...(campos.validadoPor !== undefined ? { validadoPor: campos.validadoPor } : {}),
          ...(campos.validadoEn !== undefined ? { validadoEn: campos.validadoEn } : {})
        },
        select: selectRecuerdo
      }) as unknown as Recuerdo
    } catch {
      return null
    }
  }

  async borrar(id: string): Promise<void> {
    await this.db.recuerdo.deleteMany({ where: { id } })
  }

  async desvincularCapitulos(personaId: string): Promise<void> {
    await this.db.recuerdo.updateMany({
      where: { personaId },
      data: { capituloId: null }
    })
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    await this.db.recuerdo.deleteMany({ where: { personaId } })
  }

  async contarPorPersona(personaId: string): Promise<number> {
    return this.db.recuerdo.count({ where: { personaId } })
  }
}

class CapitulosPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(capitulo: Capitulo): Promise<Capitulo> {
    return this.db.capitulo.create({ data: capitulo, select: selectCapitulo })
  }

  async listarPorPersona(
    personaId: string,
    filtro: FiltroPaginacion
  ): Promise<Pagina<Capitulo>> {
    const filas = await this.db.capitulo.findMany({
      where: { personaId },
      orderBy: [{ numero: 'asc' }, { id: 'asc' }],
      take: filtro.limit,
      select: selectCapitulo
    })
    return { items: filas as unknown as Capitulo[], siguienteCursor: null, tieneMas: false }
  }

  async actualizar(id: string, campos: Partial<Capitulo>): Promise<Capitulo | null> {
    try {
      return await this.db.capitulo.update({ where: { id }, data: campos, select: selectCapitulo })
    } catch {
      return null
    }
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    await this.db.capitulo.deleteMany({ where: { personaId } })
  }
}

class LibrosPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(libro: Libro): Promise<Libro> {
    return this.db.libro.create({
      data: {
        personaId: libro.personaId,
        titulo: libro.titulo,
        estado: libro.estado,
        version: libro.version,
        generadoEn: libro.generadoEn
      },
      select: selectLibro
    })
  }

  async obtenerPorId(id: string): Promise<Libro | null> {
    return this.db.libro.findUnique({ where: { id }, select: selectLibro })
  }

  async obtenerUltimoPorPersona(personaId: string): Promise<Libro | null> {
    return this.db.libro.findFirst({
      where: { personaId },
      orderBy: { createdAt: 'desc' },
      select: selectLibro
    })
  }

  async actualizar(id: string, campos: Partial<Libro>): Promise<Libro | null> {
    try {
      return await this.db.libro.update({ where: { id }, data: campos, select: selectLibro })
    } catch {
      return null
    }
  }

  async listarPorPersona(personaId: string, filtro: FiltroPaginacion): Promise<Pagina<Libro>> {
    const filas = await this.db.libro.findMany({
      where: { personaId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectLibro
    })
    return aPagina(filas, filtro.limit)
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    await this.db.libro.deleteMany({ where: { personaId } })
  }
}

class AlertasPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(alerta: AlertaBienestar): Promise<AlertaBienestar> {
    return this.db.alertaBienestar.create({ data: alerta, select: selectAlerta })
  }

  async listarPorPersona(
    personaId: string,
    filtro: FiltroPaginacion
  ): Promise<Pagina<AlertaBienestar>> {
    const filas = await this.db.alertaBienestar.findMany({
      where: { personaId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectAlerta
    })
    return aPagina(filas, filtro.limit)
  }

  async resolver(id: string, fecha: Date): Promise<AlertaBienestar | null> {
    try {
      return await this.db.alertaBienestar.update({
        where: { id },
        data: { resueltaEn: fecha },
        select: selectAlerta
      })
    } catch {
      return null
    }
  }

  async contarPendientes(personaId: string): Promise<number> {
    return this.db.alertaBienestar.count({ where: { personaId, resueltaEn: null } })
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    await this.db.alertaBienestar.deleteMany({ where: { personaId } })
  }
}

class DispositivosPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(datos: DatosToken): Promise<TokenDispositivo> {
    try {
      return await this.db.tokenDispositivo.create({
        data: {
          personaId: datos.personaId,
          tokenHash: datos.tokenHash,
          nombre: datos.nombre,
          expiresAt: datos.expiresAt
        },
        select: selectToken
      })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ErrorConflicto('El token de dispositivo ya existe.')
      }
      throw error
    }
  }

  async buscarPorHash(tokenHash: string): Promise<TokenDispositivo | null> {
    return this.db.tokenDispositivo.findUnique({ where: { tokenHash }, select: selectToken })
  }

  async listarPorPersona(
    personaId: string,
    filtro: FiltroPaginacion
  ): Promise<Pagina<TokenDispositivo>> {
    const filas = await this.db.tokenDispositivo.findMany({
      where: { personaId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectToken
    })
    return aPagina(filas, filtro.limit)
  }

  async revocar(id: string, fecha: Date): Promise<TokenDispositivo | null> {
    try {
      return await this.db.tokenDispositivo.update({
        where: { id },
        data: { revocadoEn: fecha },
        select: selectToken
      })
    } catch {
      return null
    }
  }

  async tocarUso(id: string, fecha: Date): Promise<void> {
    await this.db.tokenDispositivo.updateMany({ where: { id }, data: { ultimoUsoEn: fecha } })
  }

  async borrarPorPersona(personaId: string): Promise<void> {
    await this.db.tokenDispositivo.deleteMany({ where: { personaId } })
  }
}

const selectAuditoria = {
  id: true,
  familiarId: true,
  familiarEmail: true,
  accion: true,
  entidad: true,
  entidadId: true,
  personaId: true,
  detalle: true,
  ip: true,
  createdAt: true
} as const

class AuditoriaPrisma {
  constructor(private readonly db: PrismaClient) {}

  async crear(datos: DatosAuditoria): Promise<RegistroAuditoria> {
    const fila = await this.db.registroAuditoria.create({
      data: {
        familiarId: datos.familiarId ?? null,
        familiarEmail: datos.familiarEmail ?? null,
        accion: datos.accion,
        entidad: datos.entidad,
        entidadId: datos.entidadId ?? null,
        personaId: datos.personaId ?? null,
        detalle: datos.detalle ? (datos.detalle as Prisma.InputJsonValue) : Prisma.JsonNull,
        ip: datos.ip ?? null
      },
      select: selectAuditoria
    })
    return como<RegistroAuditoria>(fila)
  }

  async listar(filtro: FiltroAuditoria): Promise<Pagina<RegistroAuditoria>> {
    const filas = await this.db.registroAuditoria.findMany({
      where: {
        ...(filtro.personaId ? { personaId: filtro.personaId } : {}),
        ...(filtro.desde ? { createdAt: { gte: filtro.desde } } : {}),
        ...whereCursorAuditoria(filtro.cursor)
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: filtro.limit + 1,
      select: selectAuditoria
    })
    return aPagina(filas.map((fila) => como<RegistroAuditoria>(fila)), filtro.limit)
  }

  async contar(): Promise<number> {
    return this.db.registroAuditoria.count()
  }
}

function whereCursorAuditoria(
  cursor: string | null | undefined
): Prisma.RegistroAuditoriaWhereInput {
  if (!cursor) return {}
  const c = decodificarCursor(cursor)
  const fecha = new Date(c.createdAt)
  return {
    OR: [{ createdAt: { lt: fecha } }, { createdAt: fecha, id: { lt: c.id } }]
  }
}

function aPagina<T extends { id: string; createdAt: Date }>(
  filas: T[],
  limit: number
): Pagina<T> {
  const items = filas.slice(0, limit)
  const tieneMas = filas.length > limit
  const ultimo = items[items.length - 1]
  return {
    items,
    siguienteCursor:
      tieneMas && ultimo
        ? codificarCursor({ createdAt: ultimo.createdAt.toISOString(), id: ultimo.id })
        : null,
    tieneMas
  }
}

function como<T>(valor: unknown): T {
  return valor as T
}
