export interface RecuerdoParaRedactar {
  titulo: string
  texto: string
  detalles: Record<string, string>
}

export interface PeticionRedaccion {
  persona: string
  etapa: string
  recuerdos: RecuerdoParaRedactar[]
}

export interface RespuestaRedaccion {
  introduccion: string
  parrafos: string[]
}

/**
 * Puerto de redacción del libro. Convierte una lista de recuerdos sueltos en
 * un capítulo que se lee como un relato, no como una ficha tras otra.
 *
 * Debe ser tolerante: si el proveedor falla, el servicio de libro conserva los
 * recuerdos tal cual y el libro sigue siendo exportable.
 */
export interface RedactorLibro {
  readonly proveedor: string
  redactar(peticion: PeticionRedaccion): Promise<RespuestaRedaccion>
}
