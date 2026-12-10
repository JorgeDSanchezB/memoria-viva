import { test, expect, type Page } from '@playwright/test'
import { ADMIN_EMAIL, ADMIN_PASSWORD } from './helpers'

const CACHE_SHELL = 'mv-v1-shell'

/**
 * Estas pruebas necesitan el service worker activo, así que corren en el
 * proyecto `service-worker`, que no lo bloquea (ver playwright.config.ts).
 */
async function esperarServiceWorker(page: Page): Promise<void> {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
    timeout: 20000
  })
}

test('el service worker precachea la shell pública y nunca cachea la API', async ({ page }) => {
  await page.goto('/ella')
  await esperarServiceWorker(page)

  const claves = await page.evaluate(() => caches.keys())
  expect(claves).toContain(CACHE_SHELL)

  const enShell = await page.evaluate(async (nombre) => {
    const cache = await caches.open(nombre)
    const peticiones = await cache.keys()
    return peticiones.map((peticion) => new URL(peticion.url).pathname)
  }, CACHE_SHELL)

  expect(enShell).toContain('/ella')
  expect(enShell).toContain('/')
  expect(enShell).toContain('/manifest.webmanifest')
  // El panel con sesión no se precachea: solo su pantalla de acceso.
  const delPanel = enShell.filter((ruta) => ruta.startsWith('/admin/') && ruta !== '/admin/login')
  expect(delPanel).toEqual([])

  // Una petición real de datos con sesión no puede dejar rastro en la caché.
  const respuesta = await page.request.post('/api/v1/auth/login', {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }
  })
  const { token } = (await respuesta.json()) as { token: string }
  const estado = await page.evaluate(async (valor) => {
    const r = await fetch('/api/v1/admin/personas?limit=5', {
      headers: { authorization: `Bearer ${valor}` }
    })
    return r.status
  }, token)
  expect(estado).toBe(200)

  const cacheadas = await page.evaluate(async () => {
    const urls: string[] = []
    for (const nombre of await caches.keys()) {
      const cache = await caches.open(nombre)
      for (const peticion of await cache.keys()) urls.push(peticion.url)
    }
    return urls
  })
  expect(cacheadas.filter((url) => url.includes('/api/'))).toEqual([])
})

test('sin red la conversación sigue abriéndose y el panel avisa', async ({ page, context }) => {
  await page.goto('/ella')
  await esperarServiceWorker(page)
  // Una recarga con el service worker ya al mando deja la copia al día.
  await page.reload()

  await context.setOffline(true)

  const conversacion = await page.goto('/ella')
  expect(conversacion?.fromServiceWorker()).toBe(true)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20000 })
  // Sin red el mensaje no puede culpar al enlace: pedir otro no arregla nada.
  await expect(page.getByText(/no hay conexión/i)).toBeVisible({ timeout: 20000 })

  const panel = await page.goto('/admin/recuerdos')
  expect(panel?.fromServiceWorker()).toBe(true)
  await expect(page.getByRole('heading', { name: 'Sin conexión' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Volver a intentar' })).toBeVisible()

  await context.setOffline(false)
})
