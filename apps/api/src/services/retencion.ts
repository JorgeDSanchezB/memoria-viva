import type { Repositorios } from '../ports/repositorios.js'
import type { Configuracion } from '../config/index.js'
import type { AlmacenAudio } from '../ports/almacenamiento-audio.js'

export interface ResultadoPurga {
  /** Días de retención aplicados. 0 significa «sin purga». */
  audioDias: number
  revisados: number
  borrados: number
  fallos: number
}

/**
 * Retención de audio. La conversación escrita se conserva porque es el valor
 * del producto; el audio bruto es el dato más pesado y más sensible, así que
 * se borra pasados los días configurados.
 *
 * Se ejecuta en lotes para no bloquear el proceso ni cargar toda la tabla.
 */
export class ServicioRetencion {
  constructor(
    private readonly repos: Repositorios,
    private readonly config: Configuracion,
    private readonly almacen: AlmacenAudio
  ) {}

  async purgarAudio(ahora: Date = new Date()): Promise<ResultadoPurga> {
    const { audioDias, lote } = this.config.limites.retencion
    if (audioDias <= 0) {
      return { audioDias, revisados: 0, borrados: 0, fallos: 0 }
    }
    const corte = new Date(ahora.getTime() - audioDias * 24 * 3600 * 1000)
    let revisados = 0
    let borrados = 0
    let fallos = 0

    // Cada vuelta procesa un lote; si el almacén falla en un turno, se deja
    // la referencia para el siguiente intento en vez de perderla.
    for (;;) {
      const turnos = await this.repos.turnos.listarConAudioAntesDe(corte, lote)
      if (turnos.length === 0) break
      revisados += turnos.length
      for (const turno of turnos) {
        if (!turno.audioRef) continue
        try {
          await this.almacen.borrar(turno.audioRef)
          await this.repos.turnos.quitarAudio(turno.id)
          borrados += 1
        } catch {
          fallos += 1
          // Si falla siempre el mismo turno, cortar evita un bucle infinito.
          if (fallos >= lote) break
        }
      }
      if (turnos.length < lote) break
      if (fallos >= lote) break
    }

    return { audioDias, revisados, borrados, fallos }
  }
}
