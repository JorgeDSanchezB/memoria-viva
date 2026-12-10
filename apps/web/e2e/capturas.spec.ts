import { test, expect } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { loginAdmin, seleccionarPersonaDeDemostracion } from './helpers'

/**
 * Herramienta de diseño, no una prueba funcional: saca capturas reales de las
 * pantallas para revisarlas a ojo. Se salta salvo que se pida explícitamente:
 *
 *   $env:CAPTURAS=1; npx playwright test capturas.spec.ts --project=chromium
 *
 * La carpeta de salida se puede cambiar con CAPTURAS_DIR.
 */
test.skip(!process.env.CAPTURAS, 'capturas solo con CAPTURAS=1')

const SALIDA = process.env.CAPTURAS_DIR ?? 'D:/PROGRAMAS/Memoria viva/capturas'
const TOKEN_DISPOSITIVO = 'demo-dispositivo-madre-2026'

test('capturas de la interfaz', async ({ page, browser }) => {
  mkdirSync(SALIDA, { recursive: true })
  const token = await loginAdmin(page)
  await seleccionarPersonaDeDemostracion(page, token)
  await page.setViewportSize({ width: 1280, height: 800 })

  await page.goto('/admin')
  await expect(page.getByText('Accesos rápidos')).toBeVisible()
  await page.screenshot({ path: `${SALIDA}/panel-inicio.png`, fullPage: true })

  await page.goto('/admin/recuerdos')
  await expect(page.getByText(/recuerdos cargados/)).toBeVisible({ timeout: 30000 })
  await page.getByText(/recuerdos cargados/).scrollIntoViewIfNeeded()
  await page.screenshot({ path: `${SALIDA}/panel-recuerdos.png` })

  await page.goto('/admin/libro')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.screenshot({ path: `${SALIDA}/panel-libro.png`, fullPage: true })

  await page.goto('/admin/ajustes')
  await expect(page.getByRole('heading', { name: 'Personas con acceso' })).toBeVisible()
  await page.screenshot({ path: `${SALIDA}/panel-ajustes.png`, fullPage: true })

  await page.goto('/admin/cuenta')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.screenshot({ path: `${SALIDA}/panel-cuenta.png` })

  const escritorio = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const acceso = await escritorio.newPage()
  await acceso.goto('/admin/login')
  await expect(acceso.getByRole('heading', { level: 1 })).toBeVisible()
  await acceso.screenshot({ path: `${SALIDA}/acceso.png` })
  await escritorio.close()

  const movil = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const ella = await movil.newPage()
  await ella.goto(`/ella?t=${TOKEN_DISPOSITIVO}`)
  await expect(ella.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30000 })
  await ella.screenshot({ path: `${SALIDA}/movil-conversacion.png` })
  await movil.close()
})