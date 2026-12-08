export interface EntradaHistorialIA {
  rol: 'usuaria' | 'ia'
  texto: string
}

export interface PeticionEntrevista {
  nombrePersona: string
  etapaActual: string
  preguntaSugerida: string
  historial: EntradaHistorialIA[]
  senalesAngustia: string[]
}

export interface RespuestaEntrevista {
  pregunta: string
  cierreSugerido: boolean
}

/**
 * Puerto de IA conversacional. El núcleo depende de esta interfaz, nunca de un
 * proveedor. Cambiar de proveedor es cambiar el adaptador inyectado.
 */
export interface EntrevistadorIA {
  readonly proveedor: string
  entrevistar(peticion: PeticionEntrevista): Promise<RespuestaEntrevista>
}
