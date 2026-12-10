/**
 * Bloqueo progresivo de inicio de sesión.
 *
 * El límite por minuto frena ráfagas, pero un atacante paciente puede probar
 * una contraseña cada minuto durante días. Aquí se cuentan los fallos por
 * cuenta y por IP y, al llegar al umbral, se cierra la puerta un rato.
 *
 * El estado vive en un `AlmacenContadores`: memoria por defecto (un solo
 * proceso) o Redis cuando hay varias instancias (`CONTADORES_MODE=redis`).
 */
import type { AlmacenContadores } from '../ports/contadores.js'
import { ContadoresMemoria } from '../adapters/contadores/memoria.js'

export interface OpcionesBloqueoLogin {
  intentosFallidos: number
  bloqueoMs: number
  ventanaMs: number
}

export interface EstadoBloqueo {
  bloqueado: boolean
  reintentarEnSegundos: number
}

export class ServicioBloqueoLogin {
  constructor(
    private readonly opciones: OpcionesBloqueoLogin,
    private readonly almacen: AlmacenContadores = new ContadoresMemoria(),
    /** Aviso de fallo del almacén (Redis caído). No bloquea el acceso. */
    private readonly onError: (error: unknown) => void = () => {}
  ) {}

  /** ¿Está la clave bloqueada ahora mismo? */
  async estado(clave: string): Promise<EstadoBloqueo> {
    if (!this.activo()) return { bloqueado: false, reintentarEnSegundos: 0 }
    try {
      const restante = await this.almacen.bloqueoRestanteMs(clave)
      if (restante <= 0) return { bloqueado: false, reintentarEnSegundos: 0 }
      return {
        bloqueado: true,
        reintentarEnSegundos: Math.max(1, Math.ceil(restante / 1000))
      }
    } catch (error) {
      // Si el almacén compartido cae, es preferible dejar entrar (el límite por
      // minuto sigue en pie) que dejar a la familia fuera de su propio panel.
      this.onError(error)
      return { bloqueado: false, reintentarEnSegundos: 0 }
    }
  }

  /** Suma un fallo y bloquea la clave si llega al umbral. */
  async registrarFallo(clave: string): Promise<void> {
    if (!this.activo()) return
    try {
      const fallos = await this.almacen.incrementar(clave, this.opciones.ventanaMs)
      if (fallos >= this.opciones.intentosFallidos) {
        await this.almacen.bloquear(clave, this.opciones.bloqueoMs)
      }
    } catch (error) {
      this.onError(error)
    }
  }

  /** Un acceso correcto limpia el contador de esa cuenta. */
  async limpiar(clave: string): Promise<void> {
    try {
      await this.almacen.limpiar(clave)
    } catch (error) {
      this.onError(error)
    }
  }

  private activo(): boolean {
    return this.opciones.intentosFallidos > 0 && this.opciones.bloqueoMs > 0
  }
}
