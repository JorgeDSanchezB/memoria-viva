import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServicioAuth, SesionAdmin, SesionDispositivo } from '../../services/auth.js'
import { ErrorAutorizacion, ErrorAutenticacion } from '../../domain/errors.js'
import { leerCookie, ponerCookie } from './cookies.js'

declare module 'fastify' {
  interface FastifyRequest {
    admin?: SesionAdmin
    dispositivo?: SesionDispositivo
  }
}

/**
 * Cómo viaja la sesión. El panel y el móvil usan cookies `HttpOnly`; la
 * cabecera `Authorization: Bearer` sigue aceptándose para clientes de API y
 * pruebas, nunca para el navegador de la familia.
 */
export interface OpcionesSesion {
  cookieSesion: string
  cookieDispositivo: string
  secure: boolean
  sameSite: 'strict' | 'lax'
  maxAgeSesionSegundos: number
  /**
   * Reemite la cookie del panel en cada petición autenticada: así la sesión
   * caduca por inactividad y no por la hora a la que se entró.
   */
  renovarSesion: boolean
}

/** Métodos que no cambian nada: el único trabajo de un rol `lector`. */
const METODOS_LECTURA = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Rutas que se autentican solas (o que crean la sesión). */
const RUTAS_PUBLICAS = new Set([
  '/api/v1/auth/login',
  '/api/v1/auth/registro',
  '/api/v1/auth/logout',
  '/api/v1/ella/enlace'
])

function rutaDe(url: string): string {
  return url.split('?')[0]
}

/**
 * Token de la petición: primero la cabecera, después la cookie. Devuelve si
 * vino por cookie porque eso decide si hay que renovarla y si el CSRF exige
 * un origen declarado.
 */
export function tokenDeLaPeticion(
  request: FastifyRequest,
  nombreCookie: string
): { valor: string; viaCookie: boolean } {
  const cabecera = request.headers.authorization
  if (cabecera?.startsWith('Bearer ')) {
    const valor = cabecera.slice('Bearer '.length).trim()
    if (valor) return { valor, viaCookie: false }
  }
  const deCookie = leerCookie(request, nombreCookie)
  if (deCookie) return { valor: deCookie, viaCookie: true }
  throw new ErrorAutenticacion('Falta la sesión.')
}

export function registrarAuth(
  app: FastifyInstance,
  auth: ServicioAuth,
  opciones: OpcionesSesion
): void {
  app.decorateRequest('admin', undefined)
  app.decorateRequest('dispositivo', undefined)

  app.addHook('onRequest', async (request, reply) => {
    const ruta = rutaDe(request.url)
    if (!ruta.startsWith('/api/v1/')) return
    if (RUTAS_PUBLICAS.has(ruta)) return
    if (ruta.startsWith('/api/v1/salud')) return
    if (ruta.startsWith('/api/v1/ella/')) {
      const { valor } = tokenDeLaPeticion(request, opciones.cookieDispositivo)
      try {
        request.dispositivo = await auth.autenticarDispositivo(valor)
      } catch (error) {
        if (error instanceof ErrorAutenticacion) {
          return reply.code(error.status).send(problema(error, request))
        }
        throw error
      }
      return
    }
    if (ruta.startsWith('/api/v1/admin/') || ruta.startsWith('/api/v1/auth/')) {
      const { valor, viaCookie } = tokenDeLaPeticion(request, opciones.cookieSesion)
      try {
        request.admin = await auth.verificarJwt(valor)
      } catch (error) {
        if (error instanceof ErrorAutenticacion) {
          return reply.code(error.status).send(problema(error, request))
        }
        throw error
      }
      if (viaCookie && opciones.renovarSesion) renovarCookieSesion(reply, auth, request.admin, opciones)
      // El rol `lector` ve el panel pero no cambia nada. Se corta aquí, en un solo
      // sitio, para que ninguna ruta nueva se olvide de comprobarlo. Las rutas
      // de `/api/v1/auth/` quedan fuera: cambiar la propia contraseña o cerrar
      // sesión no es administrar.
      if (
        request.admin.rol === 'lector' &&
        ruta.startsWith('/api/v1/admin/') &&
        !METODOS_LECTURA.has(request.method)
      ) {
        throw new ErrorAutorizacion('Tu cuenta es de solo lectura: no puede cambiar nada.')
      }
    }
  })
}

/** Reemite la cookie del panel con un token nuevo y su ventana completa. */
export function renovarCookieSesion(
  reply: FastifyReply,
  auth: ServicioAuth,
  admin: SesionAdmin,
  opciones: OpcionesSesion
): void {
  ponerCookie(reply, opciones.cookieSesion, auth.renovarToken(admin.familiarId, admin.rol), {
    maxAgeSegundos: opciones.maxAgeSesionSegundos,
    secure: opciones.secure,
    sameSite: opciones.sameSite
  })
}

function problema(error: ErrorAutenticacion, request: FastifyRequest) {
  return {
    type: `urn:memoria-viva:problem:${error.codigo}`,
    title: 'No autenticado',
    status: error.status,
    detail: error.message,
    instance: request.url,
    code: error.codigo
  }
}

export function exigirAdmin(request: FastifyRequest): SesionAdmin {
  if (!request.admin) throw new ErrorAutenticacion()
  return request.admin
}

export function exigirDispositivo(request: FastifyRequest): SesionDispositivo {
  if (!request.dispositivo) throw new ErrorAutenticacion()
  return request.dispositivo
}

/**
 * La familia con rol `lector` puede ver el panel, pero no exportar la historia
 * ni consultar el registro de auditoría: son las dos salidas de datos.
 */
export function exigirAccesoCompleto(request: FastifyRequest): SesionAdmin {
  const admin = exigirAdmin(request)
  if (admin.rol === 'lector') {
    throw new ErrorAutorizacion('Tu cuenta es de solo lectura: no puede exportar ni ver el registro.')
  }
  return admin
}

export function respuestaProblem(
  reply: FastifyReply,
  status: number,
  codigo: string,
  titulo: string,
  detalle: string,
  instance: string
) {
  return reply.code(status).type('application/problem+json').send({
    type: `urn:memoria-viva:problem:${codigo}`,
    title: titulo,
    status,
    detail: detalle,
    instance,
    code: codigo
  })
}