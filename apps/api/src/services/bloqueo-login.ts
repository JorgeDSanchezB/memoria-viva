/**
 * Bloqueo progresivo de inicio de sesión.
 *
 * El límite por minuto frena ráfagas, pero un atacante paciente puede probar
 * una contraseña cada minuto durante días. Aquí se cuentan los fallos por
 * cuenta y por IP y, al llegar al umbral, se cierra la puerta un rato.
 *
 * Vive en memoria: el despliegue previsto es un solo proceso de API, así que
 * reiniciar el servicio borra los contadores. Si algún día hay varias
 * instancias habrá que mover este estado a Redis.
 */
export interface OpcionesBloqueoLogin {
  intentosFallidos: number
  bloqueoMs: number
  ventanaMs: number
}

export interface EstadoBloqueo {
  bloqueado: boolean
  reintentarEnSegundos: number
}

interface Registro {
  fallos: number
  primerFalloEn: number
  bloqueadoHasta: number
}

/** Tope de entradas para que un atacante no llene la memoria con claves. */
const MAX_REGISTROS = 5000

export class ServicioBloqueoLogin {
  private readonly registros = new Map<string, Registro>()

  constructor(private readonly opciones: OpcionesBloqueoLogin) {}

  /** ¿Está la clave bloqueada ahora mismo? */
  estado(clave: string, ahora = Date.now()): EstadoBloqueo {
    if (!this.activo()) return { bloqueado: false, reintentarEnSegundos: 0 }
    const registro = this.registros.get(clave)
    if (!registro || registro.bloqueadoHasta <= ahora) {
      return { bloqueado: false, reintentarEnSegundos: 0 }
    }
    return {
      bloqueado: true,
      reintentarEnSegundos: Math.max(1, Math.ceil((registro.bloqueadoHasta - ahora) / 1000))
    }
  }

  /** Suma un fallo y bloquea la clave si llega al umbral. */
  registrarFallo(clave: string, ahora = Date.now()): void {
    if (!this.activo()) return
    this.purgar(ahora)
    const registro = this.registros.get(clave)
    if (!registro || ahora - registro.primerFalloEn > this.opciones.ventanaMs) {
      this.registros.set(clave, { fallos: 1, primerFalloEn: ahora, bloqueadoHasta: 0 })
      return
    }
    registro.fallos += 1
    if (registro.fallos >= this.opciones.intentosFallidos) {
      registro.bloqueadoHasta = ahora + this.opciones.bloqueoMs
    }
  }

  /** Un acceso correcto limpia el contador de esa cuenta. */
  limpiar(clave: string): void {
    this.registros.delete(clave)
  }

  private activo(): boolean {
    return this.opciones.intentosFallidos > 0 && this.opciones.bloqueoMs > 0
  }

  private purgar(ahora: number): void {
    for (const [clave, registro] of this.registros) {
      const bloqueoVencido = registro.bloqueadoHasta <= ahora
      const ventanaVencida = ahora - registro.primerFalloEn > this.opciones.ventanaMs
      if (bloqueoVencido && ventanaVencida) this.registros.delete(clave)
    }
    // Si aun así crece demasiado, se descartan las entradas más antiguas.
    while (this.registros.size > MAX_REGISTROS) {
      const primera = this.registros.keys().next()
      if (primera.done) break
      this.registros.delete(primera.value)
    }
  }
}
