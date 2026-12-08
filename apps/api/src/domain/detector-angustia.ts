import type { AlertasConfig } from '../config/alertas.js'

export interface DeteccionAngustia {
  detectada: boolean
  senales: string[]
}

/**
 * Heurística configurable de bienestar. No diagnostica: solo marca que la
 * usuaria mencionó una señal de angustia para ofrecer cierre y avisar.
 */
export class DetectorAngustia {
  private readonly senales: string[]

  constructor(private readonly config: AlertasConfig) {
    this.senales = config.senalesAngustia.map((s) => s.toLowerCase())
  }

  detectar(texto: string | null | undefined): DeteccionAngustia {
    if (!texto) return { detectada: false, senales: [] }
    const normalizado = texto.toLowerCase()
    const encontradas = this.senales.filter((senal) => normalizado.includes(senal))
    return {
      detectada: encontradas.length >= this.config.umbralCoincidencias,
      senales: encontradas
    }
  }

  mensajeCierre(): string {
    return this.config.mensajeCierre
  }
}
