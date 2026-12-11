import type { RecuerdoExtraido } from '../ports/entrevistador-ia.js'

/** Respuestas que no dan para un recuerdo: saludos, dudas, negativas. */
const SIN_CONTENIDO =
  /^(hola|buenas|buenos d[ií]as|buenas tardes|buenas noches|no|nada|ninguno|ninguna|no s[eé]|no lo s[eé]|no me acuerdo|no recuerdo|ni idea|pues nada|ya|vale|ok)[\s.!?,]*$/i

/**
 * Por debajo de esto no hay relato: es un monosílabo. Antes el umbral estaba en
 * 24 caracteres y respuestas cortas pero con contenido ("mi mamá", "en Cuenca")
 * se perdían sin dejar rastro, que es justo lo que hace pensar que no se guarda
 * nada. Lo que la persona dice queda; si es poco, se puede editar o descartar.
 */
const MIN_CARACTERES = 3

/** Un título más largo que esto deja de leerse de un vistazo en el panel. */
const MAX_TITULO = 68

function recortarEnPalabra(texto: string, maximo: number): string {
  if (texto.length <= maximo) return texto
  const corte = texto.slice(0, maximo)
  const ultimoEspacio = corte.lastIndexOf(' ')
  const base = ultimoEspacio > maximo * 0.5 ? corte.slice(0, ultimoEspacio) : corte
  return `${base.replace(/[\s,;:.]+$/, '')}…`
}

function mayusculaInicial(texto: string): string {
  if (!texto) return texto
  return texto.charAt(0).toLocaleUpperCase('es') + texto.slice(1)
}

/**
 * Convierte lo que la persona acaba de contar en un recuerdo, sin modelo de por
 * medio. Es deliberadamente conservador: prefiere no crear nada antes que
 * llenar el archivo de ruido. Se usa en modo demo y como red de seguridad si la
 * IA no devuelve un recuerdo utilizable.
 */
export function extraerRecuerdoHeuristico(texto: string): RecuerdoExtraido | null {
  const limpio = texto.replace(/\s+/g, ' ').trim()
  if (limpio.length < MIN_CARACTERES) return null
  if (SIN_CONTENIDO.test(limpio)) return null

  // El título es la primera frase: es lo que la familia va a leer en la lista.
  const primeraFrase = limpio.split(/(?<=[.!?…])\s+/)[0] ?? limpio
  const sinPunto = primeraFrase.replace(/[.!?…]+$/, '').trim()
  const titulo = mayusculaInicial(recortarEnPalabra(sinPunto || limpio, MAX_TITULO))

  return {
    tipo: 'anecdota',
    titulo,
    descripcion: limpio,
    etiquetas: []
  }
}

/**
 * Valida lo que devuelve el modelo antes de guardarlo. Un recuerdo con título o
 * cuerpo vacíos, o con un tipo que no existe, se descarta en vez de entrar en
 * cuarentena: el turno ya está a salvo y la conversación no debe romperse.
 */
export function sanearRecuerdo(
  crudo: unknown,
  tiposValidos: readonly string[]
): RecuerdoExtraido | null {
  if (!crudo || typeof crudo !== 'object') return null
  const datos = crudo as Record<string, unknown>
  const titulo = typeof datos.titulo === 'string' ? datos.titulo.trim() : ''
  const descripcion = typeof datos.descripcion === 'string' ? datos.descripcion.trim() : ''
  if (titulo.length < 3 || descripcion.length < 10) return null

  const tipoCrudo = typeof datos.tipo === 'string' ? datos.tipo.trim() : ''
  const tipo = tiposValidos.includes(tipoCrudo) ? tipoCrudo : 'anecdota'

  const etiquetas = Array.isArray(datos.etiquetas)
    ? datos.etiquetas
        .filter((e): e is string => typeof e === 'string')
        .map((e) => e.trim())
        .filter((e) => e.length > 0 && e.length <= 40)
        .slice(0, 6)
    : []

  return {
    tipo,
    titulo: mayusculaInicial(recortarEnPalabra(titulo, 120)),
    descripcion: descripcion.slice(0, 4000),
    etiquetas
  }
}
