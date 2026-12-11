import type { GeneroPersona } from '../domain/types.js'

export interface EntradaHistorialIA {
  rol: 'usuaria' | 'ia'
  texto: string
}

/**
 * Recuerdo listo para guardar, ya separado de la conversación. Se construye
 * solo con lo que la persona contó: nunca se inventan datos que no estén en su
 * respuesta.
 */
export interface RecuerdoExtraido {
  tipo: string
  titulo: string
  descripcion: string
  etiquetas: string[]
}

export interface PeticionEntrevista {
  nombrePersona: string
  /** `null` cuando no se ha indicado: se usa un trato neutro. */
  genero: GeneroPersona
  etapaActual: string
  preguntaSugerida: string
  /** Lo que la persona acaba de contar en este turno. */
  respuestaUsuaria: string
  historial: EntradaHistorialIA[]
  senalesAngustia: string[]
}

export interface RespuestaEntrevista {
  pregunta: string
  cierreSugerido: boolean
  /** `null` si lo contado no da para un recuerdo (saludo, duda, «no sé»). */
  recuerdo: RecuerdoExtraido | null
}

/**
 * Puerto de IA conversacional. El núcleo depende de esta interfaz, nunca de un
 * proveedor. Cambiar de proveedor es cambiar el adaptador inyectado.
 */
export interface EntrevistadorIA {
  readonly proveedor: string
  entrevistar(peticion: PeticionEntrevista): Promise<RespuestaEntrevista>
}
