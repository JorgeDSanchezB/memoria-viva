import type { FastifyRequest } from 'fastify'
import type { Contenedor } from '../../container.js'
import { ErrorAutenticacion, ErrorDominio } from '../../domain/errors.js'
import { leerCookie } from './cookies.js'

export interface Identidad {
  /** La familia ve todo; el enlace de una persona, solo lo suyo. */
  esAdmin: boolean
  personaId: string | null
}

/**
 * Quién pide un binario (audio o foto). Se prueban, en orden: la cabecera, la
 * cookie del panel y la cookie del móvil. Esas rutas quedan fuera del gancho de
 * autenticación porque una etiqueta `<img>` no puede mandar cabeceras propias,
 * pero sí manda cookies.
 */
export async function identidadDeLaPeticion(
  c: Contenedor,
  request: FastifyRequest
): Promise<Identidad> {
  const sesion = c.config.limites.seguridad.sesion
  const candidatos: string[] = []
  const cabecera = request.headers.authorization
  if (cabecera?.startsWith('Bearer ')) {
    const valor = cabecera.slice('Bearer '.length).trim()
    if (valor) candidatos.push(valor)
  }
  const cookieAdmin = leerCookie(request, sesion.cookie)
  if (cookieAdmin) candidatos.push(cookieAdmin)
  const cookieDispositivo = leerCookie(request, sesion.cookieDispositivo)
  if (cookieDispositivo) candidatos.push(cookieDispositivo)

  let ultimo: unknown = null
  for (const token of candidatos) {
    try {
      await c.auth.verificarJwt(token)
      return { esAdmin: true, personaId: null }
    } catch (error) {
      ultimo = error
    }
    try {
      const dispositivo = await c.auth.autenticarDispositivo(token)
      return { esAdmin: false, personaId: dispositivo.personaId }
    } catch (error) {
      ultimo = error
    }
  }
  // Un enlace revocado conserva su error (autorización); sin candidatos, 401.
  if (ultimo instanceof ErrorDominio) throw ultimo
  throw new ErrorAutenticacion()
}