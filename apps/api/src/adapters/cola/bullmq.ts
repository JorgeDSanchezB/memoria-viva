import { Queue } from 'bullmq'
import { Redis } from 'ioredis'
import type { PuertoCola, TrabajoLibro, TrabajoTurno } from '../../ports/cola.js'

export const COLA_TURNOS = 'memoria-viva-turnos'
export const COLA_LIBROS = 'memoria-viva-libros'

/**
 * Cola de producción sobre Redis/BullMQ. El worker consume los trabajos en
 * apps/api/src/worker.ts; la API solo encola.
 */
export class ColaBullMQ implements PuertoCola {
  private readonly conexion: Redis
  private readonly turnos: Queue
  private readonly libros: Queue

  constructor(url: string) {
    this.conexion = new Redis(url, { maxRetriesPerRequest: null })
    this.turnos = new Queue(COLA_TURNOS, { connection: this.conexion })
    this.libros = new Queue(COLA_LIBROS, { connection: this.conexion })
  }

  async encolarProcesarTurno(trabajo: TrabajoTurno): Promise<void> {
    await this.turnos.add('procesar-turno', trabajo, {
      attempts: 1,
      removeOnComplete: 50,
      removeOnFail: 100
    })
  }

  async encolarGenerarLibro(trabajo: TrabajoLibro): Promise<void> {
    await this.libros.add('generar-libro', trabajo, {
      attempts: 1,
      removeOnComplete: 20,
      removeOnFail: 50
    })
  }

  async cerrar(): Promise<void> {
    await this.turnos.close()
    await this.libros.close()
    await this.conexion.quit()
  }
}
