import type { AlmacenContadores } from '../../ports/contadores.js'

interface Registro {
  fallos: number
  desde: number
  ventanaMs: number
  bloqueadoHasta: number
}

/** Tope de entradas para que un atacante no llene la memoria con claves. */
const MAX_REGISTROS = 5000

/**
 * Implementación de un solo proceso. El reloj se inyecta para poder probar la
 * caducidad de la ventana sin esperar.
 */
export class ContadoresMemoria implements AlmacenContadores {
  private readonly registros = new Map<string, Registro>()

  constructor(private readonly ahora: () => number = Date.now) {}

  async incrementar(clave: string, ventanaMs: number): Promise<number> {
    const t = this.ahora()
    this.purgar(t)
    const registro = this.registros.get(clave)
    if (!registro || t - registro.desde > ventanaMs) {
      this.registros.set(clave, { fallos: 1, desde: t, ventanaMs, bloqueadoHasta: 0 })
      return 1
    }
    registro.fallos += 1
    return registro.fallos
  }

  async bloquear(clave: string, bloqueoMs: number): Promise<void> {
    const t = this.ahora()
    this.purgar(t)
    const registro = this.registros.get(clave) ?? {
      fallos: 0,
      desde: t,
      ventanaMs: 0,
      bloqueadoHasta: 0
    }
    registro.bloqueadoHasta = t + bloqueoMs
    this.registros.set(clave, registro)
  }

  async bloqueoRestanteMs(clave: string): Promise<number> {
    const registro = this.registros.get(clave)
    if (!registro) return 0
    return Math.max(0, registro.bloqueadoHasta - this.ahora())
  }

  async limpiar(clave: string): Promise<void> {
    this.registros.delete(clave)
  }

  /** Descarta lo que ya no sirve: bloqueo vencido y ventana cerrada. */
  private purgar(ahora: number): void {
    for (const [clave, registro] of this.registros) {
      const bloqueoVencido = registro.bloqueadoHasta <= ahora
      const ventanaVencida = ahora - registro.desde > registro.ventanaMs
      if (bloqueoVencido && ventanaVencida) this.registros.delete(clave)
    }
    while (this.registros.size > MAX_REGISTROS) {
      const primera = this.registros.keys().next()
      if (primera.done) break
      this.registros.delete(primera.value)
    }
  }
}
