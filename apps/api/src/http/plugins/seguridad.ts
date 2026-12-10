import type { FastifyInstance, FastifyRequest } from 'fastify'
import helmet from '@fastify/helmet'
import type { Limites } from '../../config/limits.js'
import { ErrorAutorizacion, ErrorDominio } from '../../domain/errors.js'
import { leerCookie } from './cookies.js'

/** Métodos que pueden cambiar estado: solo en ellos se mira el origen. */
const METODOS_QUE_MUTAN = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const METODOS_CON_CUERPO = new Set(['POST', 'PUT', 'PATCH'])

/**
 * Rutas que abren sesión: no autentican con la cookie que puedan traer, así que
 * no se les exige origen. La cookie no viaja entre sitios (`SameSite=Strict`),
 * y ninguna de las dos puede leer datos de la cuenta.
 */
const RUTAS_SIN_CSRF = new Set(['/api/v1/auth/login', '/api/v1/auth/registro'])

/**
 * Cabeceras de seguridad, tope temprano de tamaño y comprobación de origen de
 * la API (fase 8.3). La CSP de las páginas HTML la pone el middleware de Next:
 * aquí solo se endurecen las respuestas de la API, que son JSON y binarios.
 */
export async function registrarSeguridad(
  app: FastifyInstance,
  limites: Limites
): Promise<void> {
  const cabeceras = limites.seguridad.cabeceras

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: directivasCsp(cabeceras.contentSecurityPolicy)
    },
    hsts:
      cabeceras.hstsMaxAgeSegundos > 0
        ? { maxAge: cabeceras.hstsMaxAgeSegundos, includeSubDomains: true }
        : false,
    referrerPolicy: { policy: cabeceras.referrerPolicy },
    xContentTypeOptions: true,
    frameguard: { action: 'deny' }
  })

  // helmet 8 ya no trae Permissions-Policy: se pone a mano desde la config.
  const permissionsPolicy = cabeceraPermissionsPolicy(cabeceras.permissionsPolicy)
  app.addHook('onSend', async (_request, reply) => {
    reply.header('permissions-policy', permissionsPolicy)
  })

  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api/v1/')) return
    comprobarTamanoDeclarado(request, limites)
    if (METODOS_QUE_MUTAN.has(request.method)) {
      comprobarOrigen(request, limites)
    }
  })
}

/**
 * Serializa el mapa de la config a la cabecera Permissions-Policy.
 * `{ microphone: [] }` produce `microphone=()`; una lista con `self` produce
 * `microphone=(self)`.
 */
export function cabeceraPermissionsPolicy(mapa: Record<string, string[]>): string {
  return Object.entries(mapa)
    .map(([rasgo, origenes]) => `${rasgo}=(${origenes.join(' ')})`)
    .join(', ')
}

/** Convierte `["default-src 'none'"]` en las directivas que espera helmet. */
export function directivasCsp(lineas: string[]): Record<string, string[]> {
  const directivas: Record<string, string[]> = {}
  for (const linea of lineas) {
    const corte = linea.indexOf(' ')
    if (corte === -1) {
      directivas[linea] = []
      continue
    }
    directivas[linea.slice(0, corte)] = linea.slice(corte + 1).split(/\s+/)
  }
  return directivas
}

/**
 * Tope de cuerpo por ruta. Se comprueba con `content-length` antes de leer
 * nada: así una petición de varios gigabytes se rechaza sin ocupar memoria ni
 * disco.
 */
export function topeDeRuta(url: string, limites: Limites): number {
  const ruta = url.split('?')[0]
  if (/^\/api\/v1\/ella\/sesiones\/[^/]+\/turnos$/.test(ruta)) {
    return limites.audio.maxBytes + limites.seguridad.holguraMultipartBytes
  }
  if (/^\/api\/v1\/admin\/personas\/[^/]+\/fotos$/.test(ruta)) {
    return limites.fotos.maxBytes + limites.seguridad.holguraMultipartBytes
  }
  return limites.seguridad.maxTamanoBodyJson
}

function comprobarTamanoDeclarado(request: FastifyRequest, limites: Limites): void {
  if (!METODOS_CON_CUERPO.has(request.method)) return
  const crudo = request.headers['content-length']
  const declarado = Number(Array.isArray(crudo) ? crudo[0] : crudo)
  if (!Number.isFinite(declarado) || declarado <= 0) return
  if (declarado > topeDeRuta(request.url, limites)) {
    throw new ErrorDominio(
      'body_demasiado_grande',
      'El cuerpo de la petición supera el tamaño permitido.',
      413
    )
  }
}

/**
 * Origen (o, en su defecto, Referer) de confianza. Si no llega ninguno —curl,
 * un cliente de API o los propios scripts de servidor— se deja pasar: la
 * defensa es contra el navegador de un tercero, no contra quien ya tiene la
 * clave de API.
 */
export function origenDeLaPeticion(request: FastifyRequest): string | null {
  const origen = request.headers.origin
  if (typeof origen === 'string' && origen && origen !== 'null') return origen
  const referer = request.headers.referer
  if (typeof referer === 'string' && referer) {
    try {
      return new URL(referer).origin
    } catch {
      return null
    }
  }
  return null
}

/**
 * Anfitriones con los que comparar: el de la propia petición y el que deja el
 * proxy inverso. La web puede vivir en otro puerto o en otro host que la API,
 * y en ese caso el proxy es quien conserva el nombre público.
 */
export function anfitrionesDe(request: FastifyRequest): string[] {
  const valores = [request.headers.host, request.headers['x-forwarded-host']]
  const nombres: string[] = []
  for (const valor of valores) {
    if (typeof valor !== 'string' || !valor) continue
    const primero = valor.split(',')[0].trim()
    try {
      nombres.push(new URL(`http://${primero}`).hostname)
    } catch {
      // Un anfitrión ilegible se ignora: no puede autorizar nada.
    }
  }
  return nombres
}

export function origenPermitido(
  origen: string,
  anfitriones: string[],
  permitidos: string[]
): boolean {
  if (permitidos.includes(origen)) return true
  try {
    return anfitriones.includes(new URL(origen).hostname)
  } catch {
    return false
  }
}

function comprobarOrigen(request: FastifyRequest, limites: Limites): void {
  const origen = origenDeLaPeticion(request)
  if (!origen) {
    // Con sesión en cookie, el navegador siempre declara el origen en las
    // peticiones que cambian estado. Si falta, no vino de nuestra página.
    if (peticionConSesionPorCookie(request, limites)) {
      throw new ErrorAutorizacion(
        'Una petición con sesión por cookie debe declarar su origen.'
      )
    }
    return
  }
  const permitidos = limites.seguridad.origenesPermitidos
  if (!origenPermitido(origen, anfitrionesDe(request), permitidos)) {
    throw new ErrorAutorizacion('El origen de la petición no es de confianza.')
  }
}

/**
 * ¿Se autentica con cookie de sesión? Un cliente que manda `Authorization` no
 * sufre CSRF: otro sitio no puede añadir cabeceras propias a la petición.
 */
function peticionConSesionPorCookie(request: FastifyRequest, limites: Limites): boolean {
  if (request.headers.authorization) return false
  if (RUTAS_SIN_CSRF.has(request.url.split('?')[0])) return false
  const { cookie, cookieDispositivo } = limites.seguridad.sesion
  return leerCookie(request, cookie) !== null || leerCookie(request, cookieDispositivo) !== null
}
