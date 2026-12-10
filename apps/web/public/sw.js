/*
 * Service worker de Memoria Viva (fase 8.2).
 *
 * Reglas:
 *  - La shell pública se precachea: la portada y /ella se abren aunque la red
 *    falle.
 *  - Nada de /api/ se cachea. Ni audio, ni fotos, ni datos del panel: los
 *    datos personales van siempre a la red.
 *  - El panel autenticado no se precachea y sus navegaciones no se guardan.
 *  - Los estáticos de Next llevan hash en el nombre: cache-first.
 *  - Cualquier otra petición no se toca.
 *
 * Al cambiar el contenido de este archivo hay que subir VERSION para que las
 * copias viejas se borren al activarse.
 */

const VERSION = 'mv-v1'
const CACHE_SHELL = `${VERSION}-shell`
const CACHE_ESTATICOS = `${VERSION}-estaticos`

/** Únicas rutas cuya navegación se guarda: ninguna es del panel con sesión. */
const RUTAS_PUBLICAS = new Set(['/', '/ella', '/admin/login', '/admin/registro'])

/** Mínimo imprescindible para abrir la conversación sin red. */
const SHELL = [
  '/',
  '/ella',
  '/admin/login',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png'
]

const EXTENSIONES_ESTATICAS = /\.(?:css|js|mjs|png|jpe?g|svg|webp|ico|woff2?|webmanifest)$/i

const SIN_RED = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0E4B33">
<title>Sin conexión · Memoria Viva</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100dvh; display: flex; align-items: center;
         justify-content: center; padding: 24px; background-color: #FAF5EC;
         background-image: radial-gradient(rgba(27,26,21,.02) 1px, transparent 1px);
         background-size: 32px 32px; color: #1B1A15;
         font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
         font-size: 24px; line-height: 1.45; }
  main { width: 100%; max-width: 30rem; background: #FFFCF6;
         border: 1px solid #E3D9C8; border-radius: 22px; padding: 28px;
         box-shadow: 0 1px 2px rgba(27,26,21,.04), 0 8px 24px -12px rgba(27,26,21,.18); }
  .ojo { font-size: 13px; font-weight: 700; letter-spacing: .16em;
         text-transform: uppercase; color: #4A463C; margin: 0 0 6px; }
  h1 { font-family: Georgia, 'Times New Roman', serif; font-weight: 500;
       font-size: 34px; line-height: 1.1; margin: 0 0 16px; color: #1B1A15; }
  p { margin: 0 0 12px; color: #4A463C; }
  .nota { color: #4A463C; font-size: 22px; }
  a { display: inline-flex; align-items: center; justify-content: center;
      min-height: 64px; margin-top: 12px; padding: 0 24px; border-radius: 18px;
      background: #0E4B33; color: #FFFCF6; font-weight: 700; font-size: 24px;
      text-decoration: none; }
  a:focus-visible { outline: 3px solid #A8451F; outline-offset: 3px; }
</style>
</head>
<body>
<main>
  <p class="ojo">Memoria Viva</p>
  <h1>Sin conexión</h1>
  <p>No hemos podido cargar esta página porque el móvil no tiene internet ahora mismo.</p>
  <p class="nota">Lo que ya estaba guardado no se ha perdido.</p>
  <a href="/ella">Volver a intentar</a>
</main>
</body>
</html>`

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_SHELL)
      // allSettled: que falte un icono no puede impedir la instalación.
      await Promise.allSettled(SHELL.map((ruta) => cache.add(ruta)))
      await self.skipWaiting()
    })()
  )
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const vigentes = new Set([CACHE_SHELL, CACHE_ESTATICOS])
      const claves = await caches.keys()
      await Promise.all(claves.filter((clave) => !vigentes.has(clave)).map((clave) => caches.delete(clave)))
      await self.clients.claim()
    })()
  )
})

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request
  if (peticion.method !== 'GET') return

  const url = new URL(peticion.url)
  if (url.origin !== self.location.origin) return
  // La API nunca se cachea: audio, fotos y datos quedan siempre en la red.
  if (url.pathname.startsWith('/api/')) return
  if (peticion.headers.has('authorization')) return

  if (peticion.mode === 'navigate') {
    evento.respondWith(navegacion(peticion, url))
    return
  }
  if (url.pathname.startsWith('/_next/static/') || EXTENSIONES_ESTATICAS.test(url.pathname)) {
    evento.respondWith(estatico(peticion))
  }
})

/**
 * Navegaciones: red primero, para no servir nunca una versión vieja del panel.
 * Solo se guarda la copia de las rutas públicas.
 */
async function navegacion(peticion, url) {
  const publica = RUTAS_PUBLICAS.has(url.pathname)
  try {
    const respuesta = await fetch(peticion)
    if (publica && respuesta.ok && respuesta.type === 'basic') {
      const cache = await caches.open(CACHE_SHELL)
      await cache.put(peticion, respuesta.clone())
    }
    return respuesta
  } catch (error) {
    const cache = await caches.open(CACHE_SHELL)
    const guardada = await cache.match(peticion)
    if (guardada) return guardada
    // El panel con sesión no tiene copia: mejor un aviso claro que una
    // pantalla en blanco.
    if (!publica) return respuestaSinRed()
    return (await cache.match('/')) ?? respuestaSinRed()
  }
}

/** Estáticos con hash en el nombre: no cambian nunca, se sirven de la copia. */
async function estatico(peticion) {
  const cache = await caches.open(CACHE_ESTATICOS)
  const guardada = await cache.match(peticion)
  if (guardada) return guardada
  try {
    const respuesta = await fetch(peticion)
    if (respuesta.ok && respuesta.type === 'basic') {
      await cache.put(peticion, respuesta.clone())
    }
    return respuesta
  } catch (error) {
    if (guardada) return guardada
    throw error
  }
}

function respuestaSinRed() {
  return new Response(SIN_RED, {
    status: 503,
    statusText: 'Sin conexión',
    headers: { 'content-type': 'text/html; charset=utf-8' }
  })
}
