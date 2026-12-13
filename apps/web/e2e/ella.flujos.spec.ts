import { test, expect } from '@playwright/test'
import { seleccionarPersonaDeDemostracion, tokenAdminApi } from './helpers'

const TOKEN = 'demo-dispositivo-madre-2026'

test('flujo por defecto: la madre conversa en su propio móvil', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/ella?t=${TOKEN}`)
  const pregunta = page.getByRole('heading', { level: 1 })
  await expect(pregunta).toBeVisible({ timeout: 20000 })
  // El enlace se canjea por una cookie y desaparece de la barra de direcciones.
  expect(new URL(page.url()).searchParams.get('t')).toBeNull()
  const textoPregunta = await pregunta.innerText()
  expect(textoPregunta.length).toBeGreaterThan(10)

  await page.getByRole('button', { name: 'Escribir' }).click()
  await page.getByLabel('Escribe tu respuesta').fill('Mi casa tenía un patio con un limonero')
  await page.getByRole('button', { name: 'Enviar' }).click()

  await expect(page.getByText('Dijiste: Mi casa tenía un patio con un limonero')).toBeVisible({
    timeout: 20000
  })
  await expect(page.getByText('La entrevistadora pregunta')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hablar' })).toBeEnabled({ timeout: 20000 })
})

test('modo acompañado: la madre conversa y el familiar ve el turno en el panel', async ({
  page,
  browser
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/ella?t=${TOKEN}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20000 })

  await page.getByRole('button', { name: 'Acompañar' }).click()
  await expect(page.getByText(/Modo acompañado/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Devolver' })).toBeVisible()

  await page.getByRole('button', { name: 'Escribir' }).click()
  await page.getByLabel('Escribe tu respuesta').fill('En modo acompañado, mi hija está conmigo')
  await page.getByRole('button', { name: 'Enviar' }).click()
  await expect(page.getByText('Dijiste: En modo acompañado')).toBeVisible({ timeout: 20000 })

  const contextoAdmin = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const paginaAdmin = await contextoAdmin.newPage()
  await paginaAdmin.goto('/admin/login')
  await paginaAdmin.getByLabel('Correo electrónico').fill('familia@memoriaviva.local')
  await paginaAdmin.getByLabel('Contraseña').fill('familiar-demo-2026')
  await paginaAdmin.getByRole('button', { name: 'Entrar' }).click()
  await expect(paginaAdmin.getByText('Accesos rápidos')).toBeVisible()
  // El login de la interfaz deja la cookie; para los ayudantes de API se pide
  // un token (los clientes de API siguen usando Bearer).
  const tokenAdmin = await tokenAdminApi(paginaAdmin)
  // Otras pruebas crean personas; se fija la sembrada para no depender del orden.
  await seleccionarPersonaDeDemostracion(paginaAdmin, tokenAdmin)
  await paginaAdmin.goto('/admin/recuerdos')
  await expect(paginaAdmin.getByText('50 recuerdos cargados')).toBeVisible({ timeout: 20000 })
  await paginaAdmin.goto('/admin')
  await expect(paginaAdmin.getByText(/En modo acompañado, mi hija está conmigo/)).toBeVisible({
    timeout: 20000
  })
  await contextoAdmin.close()
})


test('si la IA falla, la conversación muestra un mensaje claro y no se bloquea', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/ella?t=${TOKEN}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20000 })

  await page.route('**/api/v1/ella/sesiones/*/turnos', async (ruta) => {
    if (ruta.request().method() !== 'POST') {
      await ruta.continue()
      return
    }
    await ruta.fulfill({
      status: 202,
      json: {
        turno: {
          id: '33333333-3333-4333-8333-333333333333',
          sesionId: '44444444-4444-4444-8444-444444444444',
          rol: 'usuaria',
          estado: 'requiere_revision',
          transcripcion: 'Respuesta que se conserva',
          texto: null,
          intentos: 3,
          errorCodigo: 'ia_servidor',
          sugerenciaCierre: false,
          createdAt: new Date().toISOString()
        }
      }
    })
  })

  await page.getByRole('button', { name: 'Escribir' }).click()
  await page.getByLabel('Escribe tu respuesta').fill('Respuesta que se conserva')
  await page.getByRole('button', { name: 'Enviar' }).click()

  await expect(page.getByText(/No he podido preparar la siguiente pregunta/)).toBeVisible()
  await expect(page.getByText('Respuesta que se conserva')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Hablar' })).toBeEnabled()
})

test('si la voz no llega transcrita, no se inventa y la pantalla pasa a escritura', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/ella?t=${TOKEN}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20000 })

  await page.route('**/api/v1/ella/sesiones/*/turnos', async (ruta) => {
    if (ruta.request().method() !== 'POST') {
      await ruta.continue()
      return
    }
    await ruta.fulfill({
      status: 202,
      json: {
        turno: {
          id: '55555555-5555-4555-8555-555555555555',
          sesionId: '66666666-6666-4666-8666-666666666666',
          rol: 'usuaria',
          estado: 'requiere_revision',
          transcripcion: null,
          texto: null,
          intentos: 1,
          errorCodigo: 'stt_sin_texto',
          sugerenciaCierre: false,
          createdAt: new Date().toISOString()
        }
      }
    })
  })

  await page.getByRole('button', { name: 'Escribir' }).click()
  await page.getByLabel('Escribe tu respuesta').fill('Lo que quería contar')
  await page.getByRole('button', { name: 'Enviar' }).click()

  // La frase de relleno del modo demo ya no existe: sin transcripción no hay
  // texto que enseñar, solo el audio guardado y una salida por escritura.
  await expect(page.getByText(/No he podido entender tu voz/)).toBeVisible()
  await expect(page.getByLabel('Escribe tu respuesta')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Volver a hablar' })).toBeVisible()
})
