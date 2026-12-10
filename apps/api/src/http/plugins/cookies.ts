import type { FastifyReply, FastifyRequest } from 'fastify'
import type { Contenedor } from '../../container.js'
import { cookieSegura } from '../../config/env.js'

/**
 * Cookies de sesión, a mano.
 *
 * Se escriben y leen aquí, sin `@fastify/cookie`, porque solo hacen falta dos
 * cosas: `HttpOnly` (el JavaScript no puede leer el token) y `SameSite=Strict`
 * (otro sitio no recibe la cookie). La firma del token ya existe: la cookie solo
 * es el transporte.
 */
export interface OpcionesCookie {
  /** `null` = cookie de sesión del navegador (sin `Max-Age`). */
  maxAgeSegundos: number | null
  secure: boolean
  sameSite: 'strict' | 'lax'
}

/** Lee una cookie por nombre. Devuelve el primer valor que coincide. */
export function leerCookie(request: FastifyRequest, nombre: string): string | null {
  const crudo = request.headers.cookie
  if (!crudo) return null
  for (const parte of crudo.split(';')) {
    const corte = parte.indexOf('=')
    if (corte === -1) continue
    if (parte.slice(0, corte).trim() !== nombre) continue
    try {
      const valor = decodeURIComponent(parte.slice(corte + 1).trim())
      return valor.length > 0 ? valor : null
    } catch {
      return null
    }
  }
  return null
}

/** Serializa la cabecera `Set-Cookie` de una sesión. */
export function serializarCookie(
  nombre: string,
  valor: string,
  opciones: OpcionesCookie
): string {
  const partes = [
    `${nombre}=${encodeURIComponent(valor)}`,
    'Path=/',
    'HttpOnly',
    `SameSite=${opciones.sameSite === 'strict' ? 'Strict' : 'Lax'}`
  ]
  if (opciones.maxAgeSegundos !== null) {
    partes.push(`Max-Age=${Math.max(0, Math.floor(opciones.maxAgeSegundos))}`)
  }
  if (opciones.secure) partes.push('Secure')
  return partes.join('; ')
}

export function ponerCookie(
  reply: FastifyReply,
  nombre: string,
  valor: string,
  opciones: OpcionesCookie
): void {
  reply.header('set-cookie', serializarCookie(nombre, valor, opciones))
}

/**
 * Invalida la cookie en el navegador. Se repiten los atributos: un borrado que
 * no coincide en `Path` o `SameSite` no borra nada.
 */
export function borrarCookie(
  reply: FastifyReply,
  nombre: string,
  opciones: Pick<OpcionesCookie, 'secure' | 'sameSite'>
): void {
  reply.header('set-cookie', serializarCookie(nombre, '', { ...opciones, maxAgeSegundos: 0 }))
}

/** Cookie del panel: dura lo mismo que el token y se renueva al usarla. */
export function opcionesCookieSesion(c: Contenedor): OpcionesCookie {
  const sesion = c.config.limites.seguridad.sesion
  return {
    maxAgeSegundos: c.env.JWT_TTL_HOURS * 3600,
    secure: cookieSegura(c.env),
    sameSite: sesion.sameSite
  }
}

/** Cookie del móvil: dura lo que le quede al enlace, ni un segundo más. */
export function opcionesCookieDispositivo(
  c: Contenedor,
  expiresAt: Date | null
): OpcionesCookie {
  const sesion = c.config.limites.seguridad.sesion
  return {
    maxAgeSegundos: expiresAt
      ? Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
      : null,
    secure: cookieSegura(c.env),
    sameSite: sesion.sameSite
  }
}