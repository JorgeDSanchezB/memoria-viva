import { test, expect } from '@playwright/test'

/**
 * Cabeceras de seguridad de las páginas HTML (fase 8.3). La CSP de la API se
 * prueba en las pruebas de Vitest.
 */
test('las páginas llevan CSP con nonce y el resto de cabeceras', async ({ page }) => {
  const respuesta = await page.goto('/ella')
  expect(respuesta).toBeTruthy()
  const cabeceras = respuesta!.headers()
  const csp = cabeceras['content-security-policy'] ?? ''
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1]
  expect(nonce).toBeTruthy()

  // Los scripts se autorizan uno a uno: sin `unsafe-inline`.
  const scriptSrc = /script-src[^;]*/.exec(csp)?.[0] ?? ''
  expect(scriptSrc).toContain("'self'")
  expect(scriptSrc).toContain(`'nonce-${nonce}'`)
  expect(scriptSrc).not.toContain('unsafe-inline')
  expect(csp).toContain("default-src 'self'")
  expect(csp).toContain("object-src 'none'")
  expect(csp).toContain("frame-ancestors 'none'")

  expect(cabeceras['x-content-type-options']).toBe('nosniff')
  expect(cabeceras['referrer-policy']).toBe('no-referrer')
  expect(cabeceras['x-frame-options']).toBe('DENY')

  // El HTML servido por Next tiene que traer el nonce en todas sus etiquetas
  // <script>. Si alguien vuelve a prerenderizar las páginas, deja de cumplirse
  // y los scripts quedarían bloqueados en el navegador.
  const html = await respuesta!.text()
  const etiquetas = html.match(/<script[^>]*>/g) ?? []
  expect(etiquetas.length).toBeGreaterThan(0)
  expect(etiquetas.filter((etiqueta) => !etiqueta.includes('nonce='))).toEqual([])
})

test('el micrófono solo se permite donde se graba', async ({ page }) => {
  const enElla = (await page.goto('/ella'))!.headers()['permissions-policy']
  expect(enElla).toContain('microphone=(self)')
  expect(enElla).toContain('camera=()')

  const enPanel = (await page.goto('/admin/login'))!.headers()['permissions-policy']
  expect(enPanel).toContain('microphone=()')
})
