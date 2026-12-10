import { test, expect } from '@playwright/test'
import { activarPersona, crearPersona, loginAdmin } from './helpers'

test('Ajustes: consentimiento, enlace, exportación y borrado completo', async ({ page }) => {
  const token = await loginAdmin(page)
  const nombre = `Prueba Ajustes ${Date.now()}`
  const personaId = await crearPersona(page, token, nombre)
  await activarPersona(page, personaId)

  await page.goto('/admin/ajustes')
  await expect(page.getByRole('heading', { name: 'Ajustes y privacidad' })).toBeVisible()
  await expect(page.getByRole('heading', { name: nombre })).toBeVisible()
  await expect(page.getByText('Consentimiento no activo')).toBeVisible()

  // Consentimiento
  await page.getByRole('button', { name: 'Otorgar consentimiento' }).click()
  await expect(page.getByText('Consentimiento otorgado.')).toBeVisible({ timeout: 20000 })
  await expect(page.getByText('Consentimiento activo')).toBeVisible()

  // Enlace del dispositivo
  await page.getByRole('button', { name: 'Crear enlace' }).click()
  await expect(page.getByText(/\/ella\?t=/)).toBeVisible({ timeout: 20000 })
  await expect(page.getByText('Móvil de la usuaria · activo')).toBeVisible()
  // La ficha del enlace muestra su caducidad (el aviso de arriba también la
  // nombra, así que se ancla al principio del texto para no caer en los dos).
  await expect(page.getByText(/^Caduca el \d{2}\/\d{2}\/\d{4}$/)).toBeVisible()

  // Revocar consentimiento
  await page.getByRole('button', { name: 'Revocar', exact: true }).first().click()
  await expect(page.getByText('Consentimiento revocado. La IA queda bloqueada.')).toBeVisible({
    timeout: 20000
  })
  await expect(page.getByText('Consentimiento no activo')).toBeVisible()

  // Exportación JSON
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar todo (JSON)' }).click()
  const archivo = await descarga
  expect(archivo.suggestedFilename()).toMatch(/\.json$/)
  // La actividad del panel se refresca sin recargar: queda constancia visible.
  await expect(page.getByText('Exportó todos los datos').first()).toBeVisible({
    timeout: 20000
  })

  // Borrado completo: primero la confirmación incorrecta no habilita el botón
  const botonBorrar = page.getByRole('button', { name: 'Borrar todos los datos' })
  await expect(botonBorrar).toBeDisabled()
  await page.getByLabel(/Para borrar, escribe BORRAR/).fill(`BORRAR ${nombre} mal`)
  await expect(botonBorrar).toBeDisabled()
  await page.getByLabel(/Para borrar, escribe BORRAR/).fill(`BORRAR ${nombre}`)
  await expect(botonBorrar).toBeEnabled()
  await botonBorrar.click()

  // La persona deja de existir en la API.
  await expect
    .poll(
      async () => {
        const respuesta = await page.request.get(`/api/v1/admin/personas/${personaId}`, {
          headers: { authorization: `Bearer ${token}` }
        })
        return respuesta.status()
      },
      { timeout: 20000 }
    )
    .toBe(404)
})

test('Ajustes: el panel exige sesión de familia', async ({ page }) => {
  await page.goto('/admin/ajustes')
  await expect(page).toHaveURL(/\/admin\/login$/, { timeout: 20000 })
})
