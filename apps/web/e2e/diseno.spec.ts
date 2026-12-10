import { test, expect, type Page } from '@playwright/test'
import { loginAdmin } from './helpers'

/**
 * Contratos de diseño que no cubre axe: contraste de la paleta, tamaño táctil,
 * escala tipográfica de /ella, reflow, movimiento reducido, un solo primario y
 * títulos por ruta. Si alguien cambia un token o un tamaño, esto falla.
 */

function aRgb(hex: string): number[] {
  const limpio = hex.replace('#', '').trim()
  const completo =
    limpio.length === 3
      ? limpio
          .split('')
          .map((c) => c + c)
          .join('')
      : limpio
  return [0, 2, 4].map((i) => parseInt(completo.slice(i, i + 2), 16))
}

function luminancia(rgb: number[]): number {
  const canal = rgb.map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * canal[0] + 0.7152 * canal[1] + 0.0722 * canal[2]
}

function contraste(a: string, b: string): number {
  const l1 = luminancia(aRgb(a))
  const l2 = luminancia(aRgb(b))
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

async function tokens(page: Page): Promise<Record<string, string>> {
  await page.goto('/ella')
  return page.evaluate(() => {
    const estilos = getComputedStyle(document.documentElement)
    const nombres = [
      '--papel',
      '--papel-hondo',
      '--papel-alto',
      '--tinta',
      '--tinta-suave',
      '--linea',
      '--borde',
      '--verde',
      '--terracota',
      '--error'
    ]
    return Object.fromEntries(nombres.map((n) => [n, estilos.getPropertyValue(n).trim()]))
  })
}

test('la paleta cumple los contrastes declarados', async ({ page }) => {
  const t = await tokens(page)
  const TEXTOS: Array<[string, string, number]> = [
    ['--tinta', '--papel', 4.5],
    ['--tinta-suave', '--papel', 4.5],
    ['--tinta-suave', '--papel-alto', 4.5],
    ['--tinta-suave', '--papel-hondo', 4.5],
    ['--papel-alto', '--verde', 4.5],
    ['--papel-alto', '--terracota', 4.5],
    ['--error', '--papel', 4.5],
    ['--error', '--papel-alto', 4.5]
  ]
  for (const [frente, fondo, minimo] of TEXTOS) {
    const ratio = contraste(t[frente], t[fondo])
    expect(ratio, `${frente} sobre ${fondo} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(minimo)
  }

  // Fronteras de controles: 3:1 (SC 1.4.11). La línea decorativa no entra.
  for (const fondo of ['--papel', '--papel-alto', '--papel-hondo']) {
    const ratio = contraste(t['--borde'], t[fondo])
    expect(ratio, `borde sobre ${fondo} = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3)
  }
})

test('/ella mantiene 24 px de texto y un solo botón primario', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ella?t=demo-dispositivo-madre-2026')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30000 })

  const pequenos = await page.evaluate(() => {
    const fuera: string[] = []
    for (const elemento of document.querySelectorAll('body *')) {
      const etiqueta = elemento.tagName
      if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(etiqueta)) continue
      const propio = Array.from(elemento.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim().length > 0
      )
      if (!propio) continue
      if (elemento.closest('[aria-hidden="true"], .sr-only')) continue
      // Fuera de pantalla (el enlace de salto sin foco) no cuenta.
      if (elemento.getBoundingClientRect().bottom < 0) continue
      const tamano = parseFloat(getComputedStyle(elemento).fontSize)
      if (tamano < 24) fuera.push(`${etiqueta}:${tamano}px:${(elemento.textContent ?? '').slice(0, 30)}`)
    }
    return fuera
  })
  expect(pequenos).toEqual([])

  const primarios = await page.locator('.boton--primario:visible').count()
  expect(primarios).toBe(1)
})

test('los controles se pueden tocar: mínimo 24 px de lado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/ella?t=demo-dispositivo-madre-2026')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30000 })

  const chicos = await page.evaluate(() => {
    const fuera: string[] = []
    for (const elemento of document.querySelectorAll('button, a, select, input, textarea')) {
      const caja = elemento.getBoundingClientRect()
      if (caja.width === 0 && caja.height === 0) continue
      if (caja.width < 24 || caja.height < 24) {
        fuera.push(`${elemento.tagName}:${Math.round(caja.width)}x${Math.round(caja.height)}`)
      }
    }
    return fuera
  })
  expect(chicos).toEqual([])
})

test('reflow: a 320 px y con texto al doble no hay desbordamiento horizontal', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/ella?t=demo-dispositivo-madre-2026')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30000 })

  // Equivale a «texto más grande» del sistema: el doble de la base.
  await page.addStyleTag({ content: 'html { font-size: 32px !important; }' })
  await page.waitForTimeout(300)

  const desborda = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1
  )
  expect(desborda).toBe(false)

  // El botón principal sigue siendo alcanzable (con scroll vertical si hace falta).
  const alcanzable = await page.evaluate(() => {
    const boton = document.querySelector('[data-accion-primaria]')
    if (!boton) return false
    boton.scrollIntoView({ block: 'center' })
    const caja = boton.getBoundingClientRect()
    return caja.top >= -1 && caja.bottom <= window.innerHeight + 1 && caja.height >= 64
  })
  expect(alcanzable).toBe(true)
})

test('con movimiento reducido no se anima nada', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/ella')
  const animaciones = await page.evaluate(() => {
    const sonda = document.createElement('div')
    sonda.className = 'onda-barra'
    document.body.appendChild(sonda)
    const duracion = getComputedStyle(sonda).animationDuration
    sonda.remove()
    return { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, duracion }
  })
  expect(animaciones.reduce).toBe(true)
  const segundos = animaciones.duracion.endsWith('ms')
    ? parseFloat(animaciones.duracion) / 1000
    : parseFloat(animaciones.duracion)
  expect(segundos).toBeLessThan(0.01)
})

test('cada pantalla tiene su propio título', async ({ page }) => {
  await page.goto('/ella')
  await expect(page).toHaveTitle('Conversación · Memoria Viva')
  await page.goto('/admin/login')
  await expect(page).toHaveTitle('Acceso · Memoria Viva')

  await loginAdmin(page)
  await page.goto('/admin')
  await expect(page).toHaveTitle('Inicio · Memoria Viva')
  await page.goto('/admin/recuerdos')
  await expect(page).toHaveTitle('Recuerdos · Memoria Viva')
  await page.goto('/admin/ajustes')
  await expect(page).toHaveTitle('Ajustes · Memoria Viva')
})