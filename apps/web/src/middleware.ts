import { NextResponse, type NextRequest } from 'next/server'

/**
 * Cabeceras de seguridad de las páginas HTML (fase 8.3).
 *
 * La CSP lleva un nonce distinto en cada petición, así que los scripts que
 * inserta Next se autorizan uno a uno y no hace falta abrir `script-src` con
 * `'unsafe-inline'`. Los estilos sí lo necesitan: la lista virtual de recuerdos
 * y algún renderizador usan el atributo `style`.
 *
 * El micrófono se permite solo en /ella, que es la única pantalla que graba.
 */
const DIRECTIVAS_BASE = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self'"
]

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID())
  const politica = [
    ...DIRECTIVAS_BASE,
    `script-src 'self' 'nonce-${nonce}'`
  ].join('; ')

  const cabeceras = new Headers(request.headers)
  cabeceras.set('x-nonce', nonce)
  cabeceras.set('content-security-policy', politica)

  const respuesta = NextResponse.next({ request: { headers: cabeceras } })
  respuesta.headers.set('content-security-policy', politica)
  respuesta.headers.set('x-content-type-options', 'nosniff')
  respuesta.headers.set('referrer-policy', 'no-referrer')
  respuesta.headers.set(
    'strict-transport-security',
    'max-age=15552000; includeSubDomains'
  )
  respuesta.headers.set('x-frame-options', 'DENY')
  respuesta.headers.set(
    'permissions-policy',
    request.nextUrl.pathname.startsWith('/ella')
      ? 'camera=(), geolocation=(), microphone=(self)'
      : 'camera=(), geolocation=(), microphone=()'
  )
  return respuesta
}

export const config = {
  // Todo menos los estáticos y las rutas de la API, que las sirve Fastify.
  matcher: ['/((?!api/|_next/static|_next/image|icon-|manifest\\.webmanifest|sw\\.js).*)']
}
