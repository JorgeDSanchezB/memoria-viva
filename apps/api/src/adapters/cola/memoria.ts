import type { PuertoCola, TrabajoLibro, TrabajoTurno } from '../../ports/cola.js'

export interface ManejadoresCola {
  procesarTurno: (trabajo: TrabajoTurno) => Promise<void>
  generarLibro: (trabajo: TrabajoLibro) => Promise<void>
}

/**
 * Cola en memoria para desarrollo sin Redis y para pruebas. Ejecuta los
 * trabajos en la misma processus, de forma asíncrona, y permite esperar a que
 * terminen con drenar(). Los reintentos los aplica el procesador.
 */
export class ColaMemoria implements PuertoCola {
  private readonly pendientes = new Set<Promise<void>>()
  private readonly trabajos: Array<TrabajoTurno | TrabajoLibro> = []
  private cerrada = false

  constructor(private readonly manejadores: ManejadoresCola) {}

  encolarProcesarTurno(trabajo: TrabajoTurno): Promise<void> {
    this.trabajos.push(trabajo)
    this.agendar(() => this.manejadores.procesarTurno(trabajo))
    return Promise.resolve()
  }

  encolarGenerarLibro(trabajo: TrabajoLibro): Promise<void> {
    this.trabajos.push(trabajo)
    this.agendar(() => this.manejadores.generarLibro(trabajo))
    return Promise.resolve()
  }

  private agendar(operacion: () => Promise<void>): void {
    if (this.cerrada) return
    const promesa = operacion()
      .catch((error: unknown) => {
        // El procesador ya ha marcado el turno/recuerdo; se registra y no se
        // propaga para no derribar el proceso.
        console.error('[cola-memoria] trabajo fallido', error)
      })
      .finally(() => {
        this.pendientes.delete(promesa)
      })
    this.pendientes.add(promesa)
  }

  async drenar(): Promise<void> {
    while (this.pendientes.size > 0) {
      await Promise.all([...this.pendientes])
    }
  }

  totalEncolados(): number {
    return this.trabajos.length
  }

  async cerrar(): Promise<void> {
    this.cerrada = true
    await this.drenar()
  }
}
