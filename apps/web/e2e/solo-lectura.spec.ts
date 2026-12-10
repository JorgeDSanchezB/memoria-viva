import { test, expect } from '@playwright/test'
import { loginAdmin } from './helpers'

/**
 * Rol de solo lectura: la familia puede dar acceso a quien solo quiere mirar.
 * La API lo hace cumplir; la interfaz esconde lo que sería un `403`.
 */
test('un familiar de solo lectura ve el panel pero no puede cambiar nada', async ({
  page,
  browser
}) => {
  const token = await loginAdmin(page)
  const email = `lector-${Date.now()}@memoriaviva.local`
  const alta = await page.request.post('/api/v1/admin/familiares', {
    headers: { authorization: `Bearer ${token}` },
    data: { nombre: 'Familiar de prueba', email, rol: 'lector' }
  })
  expect(alta.status()).toBe(201)
  const { passwordTemporal } = (await alta.json()) as { passwordTemporal: string }

  const contexto = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const lector = await contexto.newPage()
  const acceso = await lector.request.post('/api/v1/auth/login', {
    data: { email, password: passwordTemporal }
  })
  expect(acceso.status()).toBe(200)
  const tokenLector = ((await acceso.json()) as { token: string }).token

  await lector.goto('/admin')
  await expect(lector.getByText('Accesos rápidos')).toBeVisible({ timeout: 30000 })
  await expect(lector.getByText('Solo lectura')).toBeVisible()

  // En Ajustes ve la información, pero no los controles de cambio ni de salida.
  await lector.goto('/admin/ajustes')
  await expect(lector.getByRole('heading', { name: 'Personas con acceso' })).toBeVisible()
  await expect(lector.getByText(/Tu cuenta es de solo lectura/)).toBeVisible()
  await expect(lector.getByRole('heading', { name: 'Añadir otra persona' })).toHaveCount(0)
  await expect(lector.getByRole('heading', { name: 'Exportar y borrar' })).toHaveCount(0)
  await expect(lector.getByRole('button', { name: 'Crear enlace' })).toHaveCount(0)

  // En Recuerdos puede leer, pero no añadir.
  await lector.goto('/admin/recuerdos')
  await expect(lector.getByRole('heading', { name: 'Recuerdos' })).toBeVisible()
  await expect(lector.getByRole('heading', { name: 'Añadir un recuerdo' })).toHaveCount(0)

  // Si intenta cambiar algo por la API, el servidor lo rechaza.
  const intento = await lector.request.post('/api/v1/admin/personas', {
    headers: { authorization: `Bearer ${tokenLector}` },
    data: { nombre: 'No debería existir' }
  })
  expect(intento.status()).toBe(403)
  expect((await intento.json()).code).toBe('autorizacion')

  await contexto.close()
})