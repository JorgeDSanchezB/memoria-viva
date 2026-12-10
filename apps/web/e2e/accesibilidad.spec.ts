import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import {
  activarPersona,
  crearPersona,
  loginAdmin,
  seleccionarPersonaDeDemostracion
} from './helpers'

const TOKEN_DISPOSITIVO = 'demo-dispositivo-madre-2026'

/** Solo falla con lo que de verdad rompe el uso: crítico y serio. */
async function analizar(page: Parameters<typeof test>[0]['page'], nombre: string) {
  // Las animaciones de entrada dejan el texto a medias durante ~330 ms; medir
  // el contraste en ese instante da falsos positivos. El modo movimiento
  // reducido es, además, el que deben ver quienes lo piden.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const graves = resultado.violations.filter(
    (v) => v.impact === 'critical' || v.impact === 'serious'
  )
  if (graves.length > 0) {
    const detalle = graves
      .map(
        (v) =>
          `- [${v.impact}] ${v.id}: ${v.help}\n    ${v.nodes
            .slice(0, 3)
            .map(
              (n) =>
                `${n.target.join(' ')} :: ${n.html.slice(0, 160)} :: ${n.failureSummary
                  ?.replace(/\n/g, ' ')
                  .slice(0, 220)}`
            )
            .join('\n    ')}`
      )
      .join('\n')
    throw new Error(`Accesibilidad en ${nombre}:\n${detalle}`)
  }
  expect(graves).toHaveLength(0)
}

test('accesibilidad: conversación de la persona mayor', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/ella?t=${TOKEN_DISPOSITIVO}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20000 })
  await analizar(page, '/ella')
})

test('accesibilidad: acceso al panel', async ({ page }) => {
  await page.goto('/admin/login')
  await expect(page.getByLabel('Correo electrónico')).toBeVisible()
  await analizar(page, '/admin/login')
})

test('accesibilidad: panel de familia', async ({ page }) => {
  const token = await loginAdmin(page)
  await seleccionarPersonaDeDemostracion(page, token)

  await page.goto('/admin')
  await expect(page.getByText('Accesos rápidos')).toBeVisible({ timeout: 20000 })
  await analizar(page, '/admin')

  await page.goto('/admin/recuerdos')
  await expect(page.getByText(/recuerdos cargados/)).toBeVisible({ timeout: 20000 })
  await analizar(page, '/admin/recuerdos')
})

test('accesibilidad: libro y ajustes', async ({ page }) => {
  const token = await loginAdmin(page)
  const nombre = `Prueba Axe ${Date.now()}`
  const personaId = await crearPersona(page, token, nombre)
  await activarPersona(page, personaId)
  try {
    await page.goto('/admin/libro')
    await expect(page.getByRole('heading', { name: 'Libro de recuerdos' })).toBeVisible()
    await analizar(page, '/admin/libro')

    await page.goto('/admin/ajustes')
    await expect(page.getByRole('heading', { name: 'Ajustes y privacidad' })).toBeVisible()
    await analizar(page, '/admin/ajustes')
  } finally {
    await page.request.delete(`/api/v1/admin/personas/${personaId}`, {
      headers: { authorization: `Bearer ${token}` },
      data: { confirmacion: `BORRAR ${nombre}` }
    })
  }
})
