import type { EntrevistadorIA, PeticionEntrevista, RespuestaEntrevista } from '../../ports/entrevistador-ia.js'
import { ErrorIA } from '../../domain/errors.js'
import { extraerRecuerdoHeuristico } from '../../domain/extraccion.js'

export type ModoFake = 'normal' | 'fallo' | 'lento' | 'invalido' | 'angustia'

export interface OpcionesFake {
  modo?: ModoFake
  latenciaMs?: number
  fallosAntesDeExito?: number
}

/**
 * Adaptador de demostración y pruebas. Nunca usa red ni credenciales y puede
 * forzarse para fallar, ir lento, devolver contenido inválido o señalar
 * angustia. Es el adaptador por defecto con IA_MODE=demo.
 */
export class FakeDeepSeekEntrevistador implements EntrevistadorIA {
  readonly proveedor = 'fake'
  private readonly modo: ModoFake
  private readonly latenciaMs: number
  private fallosRestantes: number
  llamadas = 0

  constructor(opciones: OpcionesFake = {}) {
    this.modo = opciones.modo ?? 'normal'
    this.latenciaMs = opciones.latenciaMs ?? 0
    this.fallosRestantes = opciones.fallosAntesDeExito ?? 0
  }

  async entrevistar(peticion: PeticionEntrevista): Promise<RespuestaEntrevista> {
    this.llamadas += 1
    if (this.latenciaMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.latenciaMs))
    }
    if (this.modo === 'fallo' || this.fallosRestantes > 0) {
      this.fallosRestantes -= 1
      throw new ErrorIA('servidor', 'Fallo forzado del adaptador de IA (modo demo).')
    }
    if (this.modo === 'invalido') {
      throw new ErrorIA('contenido_invalido', 'Contenido inválido forzado.')
    }
    if (this.modo === 'angustia') {
      return {
        pregunta:
          'Gracias por contármelo. Podemos parar cuando tú quieras. ¿Quieres cerrar la conversación y descansar?',
        cierreSugerido: true,
        recuerdo: extraerRecuerdoHeuristico(peticion.respuestaUsuaria)
      }
    }
    return {
      pregunta: peticion.preguntaSugerida,
      cierreSugerido: false,
      // En modo demo no hay modelo que lea la respuesta: se guarda tal cual se
      // contó, con un título sacado de su primera frase.
      recuerdo: extraerRecuerdoHeuristico(peticion.respuestaUsuaria)
    }
  }
}

/** Segundo proveedor falso para demostrar conmutación sin tocar el núcleo. */
export class SegundoProveedorEntrevistador implements EntrevistadorIA {
  readonly proveedor = 'segundo'

  async entrevistar(peticion: PeticionEntrevista): Promise<RespuestaEntrevista> {
    return {
      pregunta: `Segundo proveedor: ${peticion.preguntaSugerida}`,
      cierreSugerido: false,
      recuerdo: extraerRecuerdoHeuristico(peticion.respuestaUsuaria)
    }
  }
}
