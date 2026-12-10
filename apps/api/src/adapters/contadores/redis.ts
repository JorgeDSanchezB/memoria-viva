import type { AlmacenContadores } from '../../ports/contadores.js'

/**
 * Lo mínimo que el adaptador necesita de un cliente Redis. ioredis lo cumple
 * tal cual; las pruebas usan un doble en memoria, sin servidor.
 */
export interface ClienteContadores {
  incr(clave: string): Promise<number>
  pexpire(clave: string, ms: number): Promise<unknown>
  set(clave: string, valor: string, modo: 'PX', ms: number): Promise<unknown>
  pttl(clave: string): Promise<number>
  del(...claves: string[]): Promise<unknown>
}

const PREFIJO = 'mv:contadores:'

/**
 * Contadores compartidos entre instancias. La ventana se apoya en la caducidad
 * de la propia clave: el primer `INCR` fija el `PEXPIRE`, y los siguientes ya
 * no lo renuevan, igual que la ventana deslizante en memoria.
 */
export class ContadoresRedis implements AlmacenContadores {
  constructor(private readonly cliente: ClienteContadores) {}

  async incrementar(clave: string, ventanaMs: number): Promise<number> {
    const k = this.claveFallos(clave)
    const total = await this.cliente.incr(k)
    if (total === 1) await this.cliente.pexpire(k, ventanaMs)
    return total
  }

  async bloquear(clave: string, bloqueoMs: number): Promise<void> {
    await this.cliente.set(this.claveBloqueo(clave), '1', 'PX', bloqueoMs)
  }

  async bloqueoRestanteMs(clave: string): Promise<number> {
    const ttl = await this.cliente.pttl(this.claveBloqueo(clave))
    return ttl > 0 ? ttl : 0
  }

  async limpiar(clave: string): Promise<void> {
    await this.cliente.del(this.claveFallos(clave), this.claveBloqueo(clave))
  }

  private claveFallos(clave: string): string {
    return `${PREFIJO}${clave}:fallos`
  }

  private claveBloqueo(clave: string): string {
    return `${PREFIJO}${clave}:bloqueo`
  }
}
