import type { Repositorios, Pagina } from '../ports/repositorios.js'
import type { Configuracion } from '../config/index.js'
import type { AlmacenAudio } from '../ports/almacenamiento-audio.js'
import type { Persona } from '../domain/types.js'
import { ErrorNoEncontrado, ErrorValidacion, ErrorDominio } from '../domain/errors.js'

export interface ResumenPersona {
  recuerdos: number
  sesiones: number
  alertasPendientes: number
  consentimientoActivo: boolean
  dispositivoActivo: boolean
}

export class ServicioDatos {
  constructor(
    private readonly repos: Repositorios,
    private readonly config: Configuracion,
    private readonly almacen: AlmacenAudio
  ) {}

  async resumen(personaId: string): Promise<ResumenPersona> {
    const consentimiento = await this.repos.consentimientos.obtenerVigente(personaId)
    const dispositivos = await this.repos.dispositivos.listarPorPersona(personaId, {
      limit: 1
    })
    return {
      recuerdos: await this.repos.recuerdos.contarPorPersona(personaId),
      sesiones: await this.repos.sesiones.contarPorPersona(personaId),
      alertasPendientes: await this.repos.alertas.contarPendientes(personaId),
      consentimientoActivo: Boolean(consentimiento?.alcance.conversacionIA),
      dispositivoActivo: dispositivos.items.some((d) => !d.revocadoEn)
    }
  }

  async exportarTodo(personaId: string): Promise<Record<string, unknown>> {
    const persona = await this.repos.personas.obtenerPorId(personaId)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    const limit = this.config.limites.paginacion.limitMaximo

    const consentimientos = await todo((cursor) =>
      this.repos.consentimientos.listarPorPersona(personaId, { limit, cursor })
    )
    const sesiones = await todo((cursor) =>
      this.repos.sesiones.listarPorPersona(personaId, { limit, cursor })
    )
    const recuerdos = await todo((cursor) =>
      this.repos.recuerdos.listar({ personaId, limit, cursor })
    )
    const capitulos = await todo((cursor) =>
      this.repos.capitulos.listarPorPersona(personaId, { limit, cursor })
    )
    const libros = await todo((cursor) =>
      this.repos.libros.listarPorPersona(personaId, { limit, cursor })
    )
    const alertas = await todo((cursor) =>
      this.repos.alertas.listarPorPersona(personaId, { limit, cursor })
    )
    const dispositivos = await todo((cursor) =>
      this.repos.dispositivos.listarPorPersona(personaId, { limit, cursor })
    )

    const sesionesCompletas = []
    for (const sesion of sesiones) {
      const turnos = await todo((cursor) =>
        this.repos.turnos.listarPorSesion(sesion.id, { limit, cursor })
      )
      sesionesCompletas.push({
        ...sesion,
        turnos: turnos.map((t) => ({
          ...t,
          audioUrl: t.audioRef ? this.almacen.url(t.audioRef) : null
        }))
      })
    }

    return {
      version: 1,
      exportadoEn: new Date().toISOString(),
      persona,
      consentimientos,
      sesiones: sesionesCompletas,
      recuerdos,
      capitulos,
      libros,
      alertas,
      dispositivos: dispositivos.map((d) => ({
        id: d.id,
        nombre: d.nombre,
        createdAt: d.createdAt,
        revocadoEn: d.revocadoEn
      }))
    }
  }

  async borrarTodo(personaId: string, confirmacion: string): Promise<{ audioBorrado: number }> {
    const persona = await this.repos.personas.obtenerPorId(personaId)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    if (confirmacion !== `BORRAR ${persona.nombre}`) {
      throw new ErrorValidacion(
        'La confirmación no coincide. Debe escribir exactamente "BORRAR" seguido del nombre.'
      )
    }
    const limit = this.config.limites.paginacion.limitMaximo
    const sesiones = await todo((cursor) =>
      this.repos.sesiones.listarPorPersona(personaId, { limit, cursor })
    )
    let audioBorrado = 0
    for (const sesion of sesiones) {
      const turnos = await todo((cursor) =>
        this.repos.turnos.listarPorSesion(sesion.id, { limit, cursor })
      )
      for (const turno of turnos) {
        if (!turno.audioRef) continue
        try {
          await this.almacen.borrar(turno.audioRef)
          audioBorrado += 1
        } catch (error) {
          throw new ErrorDominio(
            'audio_no_borrado',
            'No se pudo borrar el audio almacenado. El borrado se ha detenido para no dejar datos huérfanos; inténtalo de nuevo.',
            500
          )
        }
      }
    }

    await this.repos.turnos.borrarPorPersona(personaId)
    await this.repos.sesiones.borrarPorPersona(personaId)
    await this.repos.consentimientos.borrarPorPersona(personaId)
    await this.repos.recuerdos.borrarPorPersona(personaId)
    await this.repos.capitulos.borrarPorPersona(personaId)
    await this.repos.libros.borrarPorPersona(personaId)
    await this.repos.alertas.borrarPorPersona(personaId)
    await this.repos.dispositivos.borrarPorPersona(personaId)
    await this.repos.personas.borrar(personaId)
    return { audioBorrado }
  }
}

async function todo<T>(
  pagina: (cursor: string | null | undefined) => Promise<Pagina<T>>
): Promise<T[]> {
  const acumulado: T[] = []
  let cursor: string | null | undefined
  do {
    const resultado = await pagina(cursor)
    acumulado.push(...resultado.items)
    cursor = resultado.siguienteCursor
  } while (cursor)
  return acumulado
}
