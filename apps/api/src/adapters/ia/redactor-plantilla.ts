import type {
  PeticionRedaccion,
  RedactorLibro,
  RespuestaRedaccion
} from '../../ports/redactor-libro.js'

/**
 * Redactor de respaldo: ordena los recuerdos y los presenta como párrafos
 * legibles sin llamar a ninguna IA. Es el modo demo y la red de seguridad si
 * el proveedor falla, para que generar el libro nunca dependa de la red.
 */
export class RedactorPlantilla implements RedactorLibro {
  readonly proveedor = 'plantilla'

  async redactar(peticion: PeticionRedaccion): Promise<RespuestaRedaccion> {
    const total = peticion.recuerdos.length
    const introduccion =
      total === 0
        ? `Este capítulo de la vida de ${peticion.persona} aún está por escribir.`
        : `Este capítulo recoge ${total === 1 ? 'un recuerdo' : `${total} recuerdos`} de la ${peticion.etapa.toLowerCase()} de ${peticion.persona}.`
    const parrafos = peticion.recuerdos
      .map((recuerdo) => {
        const texto = recuerdo.texto.trim()
        if (!texto) return ''
        return `${recuerdo.titulo}. ${texto}`
      })
      .filter((parrafo) => parrafo.length > 0)
    return { introduccion, parrafos }
  }
}
