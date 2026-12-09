import { Queue } from 'bullmq'
import type { PuertoCola, TrabajoLibro, TrabajoTurno } from '../../ports/cola.js'

export const COLA_TURNOS = 'memoria-viva-turnos'
export const COLA_LIBROS = 'memoria-viva-libros'

export interface OpcionesRedis {
  host: string
  port: number
  username?: string
  password?: string
  tls?: Record<string, never>
  maxRetriesPerRequest: null
}

/**
 * Traduce `redis://usuario:clave@host:puerto` a las opciones que espera BullMQ.
 * Pasar opciones (en vez de una instancia de ioredis) evita acoplar la cola a
 * una versión concreta del cliente y deja que BullMQ gestione sus conexiones.
 */
export function opcionesRedisDesdeUrl(url: string): OpcionesRedis {
  const parseada = new URL(url)
  const base: OpcionesRedis = {
    host: parseada.hostname || 'localhost',
    port: parseada.port ? Number(parseada.port) : 6379,
    maxRetriesPerRequest: null
  }
  if (parseada.username) base.username = decodeURIComponent(parseada.username)
  if (parseada.password) base.password = decodeURIComponent(parseada.password)
  if (parseada.protocol === 'rediss:') base.tls = {}
  return base
}

/**
 * Cola de producción sobre Redis/BullMQ. El worker consume los trabajos en
 * apps/api/src/worker.ts; la API solo encola.
 */
export class ColaBullMQ implements PuertoCola {
  private readonly turnos: Queue
  private readonly libros: Queue

  constructor(url: string) {
    const connection = opcionesRedisDesdeUrl(url)
    this.turnos = new Queue(COLA_TURNOS, { connection })
    this.libros = new Queue(COLA_LIBROS, { connection })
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
  }
}
