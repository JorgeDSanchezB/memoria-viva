import { test, expect, type Page } from '@playwright/test'

const viewports = [
  { nombre: 'smartphone', ancho: 390, alto: 844 },
  { nombre: 'tablet', ancho: 768, alto: 1024 },
  { nombre: 'desktop', ancho: 1280, alto: 800 }
]

const TOKEN = 'demo-dispositivo-madre-2026'

async function abrirElla(page: Page, ancho: number, alto: number): Promise<void> {
  await page.setViewportSize({ width: ancho, height: alto })
  await page.goto(`/ella?t=${TOKEN}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20000 })
  await asentar(page)
}

/**
 * La pantalla entra con una coreografía de opacidad. Medir el contraste a
 * mitad de la animación da un color mezclado con el fondo (2:1 en vez de 12:1)
 * y la prueba falla según cómo de cargada esté la máquina. Se termina la
 * animación antes de medir; las infinitas no se pueden terminar y se ignoran.
 */
async function asentar(page: Page): Promise<void> {
  await page.evaluate(() => {
    for (const animacion of document.getAnimations()) {
      try {
        animacion.finish()
      } catch {
        // Animaciones infinitas (brillo, ondas): se quedan como están.
      }
    }
  })
}

async function contraste(page: Page, selector: string): Promise<number> {
  return page.evaluate((sel) => {
    const elemento = document.querySelector(sel)
    if (!elemento) return 0
    const estilos = getComputedStyle(elemento)
    function parsear(color: string): number[] {
      const valores = color.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0]
      return valores.slice(0, 3)
    }
    function luminancia(rgb: number[]): number {
      const canal = rgb.map((v) => {
        const c = v / 255
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
      })
      return 0.2126 * canal[0] + 0.7152 * canal[1] + 0.0722 * canal[2]
    }
    const frente = parsear(estilos.color)
    let fondo = parsear(estilos.backgroundColor)
    if (fondo.every((v) => v === 0)) fondo = [251, 247, 240]
    const l1 = luminancia(frente)
    const l2 = luminancia(fondo)
    const claro = Math.max(l1, l2)
    const oscuro = Math.min(l1, l2)
    return (claro + 0.05) / (oscuro + 0.05)
  }, selector)
}

for (const viewport of viewports) {
  test(`vista /ella accesible en ${viewport.nombre} (${viewport.ancho}x${viewport.alto})`, async ({
    page
  }) => {
    await abrirElla(page, viewport.ancho, viewport.alto)

    const tipografia = await page.evaluate(() => {
      const h1 = document.querySelector('h1')
      const primario = document.querySelector('[data-accion-primaria]')
      const parrafo = document.querySelector('main p')
      return {
        h1: h1 ? parseFloat(getComputedStyle(h1).fontSize) : 0,
        parrafo: parrafo ? parseFloat(getComputedStyle(parrafo).fontSize) : 0,
        altoBoton: primario ? primario.getBoundingClientRect().height : 0,
        anchoBoton: primario ? primario.getBoundingClientRect().width : 0
      }
    })
    expect(tipografia.h1).toBeGreaterThanOrEqual(24)
    expect(tipografia.parrafo).toBeGreaterThanOrEqual(24)
    expect(tipografia.altoBoton).toBeGreaterThanOrEqual(64)
    expect(tipografia.anchoBoton).toBeGreaterThan(100)

    const primarios = await page.locator('[data-accion-primaria]').count()
    expect(primarios).toBe(1)

    const contrasteTexto = await contraste(page, 'h1')
    expect(contrasteTexto).toBeGreaterThanOrEqual(4.5)
    const contrasteBoton = await contraste(page, '[data-accion-primaria]')
    expect(contrasteBoton).toBeGreaterThanOrEqual(4.5)

    const desborda = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    )
    expect(desborda).toBe(false)

    const demo = page.getByText('Modo demo')
    await expect(demo).toBeVisible()

    // No se exige que la página quepa sin scroll: a zoom 200 % o con texto
    // ampliado debe poder recorrerse. Lo que no vale es recortar contenido.
    const alcanzable = await page.evaluate(() => {
      const boton = document.querySelector('[data-accion-primaria]')
      if (!boton) return false
      boton.scrollIntoView({ block: 'center' })
      const caja = boton.getBoundingClientRect()
      return (
        caja.top >= -1 &&
        caja.bottom <= window.innerHeight + 1 &&
        document.documentElement.scrollWidth <= window.innerWidth + 1
      )
    })
    expect(alcanzable).toBe(true)
  })
}

test('la misma URL funciona en los tres tamaños sin detectar dispositivo', async ({ page }) => {
  await abrirElla(page, 390, 844)
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(
    'Hola, ¿empezamos a conversar?',
    { timeout: 20000 }
  )
  const preguntaMovil = await page.getByRole('heading', { level: 1 }).innerText()
  await page.setViewportSize({ width: 768, height: 1024 })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(preguntaMovil)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(preguntaMovil)
})
