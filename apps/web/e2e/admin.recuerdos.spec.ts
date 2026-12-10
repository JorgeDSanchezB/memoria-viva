import { test, expect, type Page } from '@playwright/test'
import { seleccionarPersonaDeDemostracion } from './helpers'

async function entrarComoFamiliar(page: Page): Promise<string> {
  const respuesta = await page.request.post('/api/v1/auth/login', {
    data: { email: 'familia@memoriaviva.local', password: 'familiar-demo-2026' }
  })
  const cuerpo = (await respuesta.json()) as { token: string }
  await page.addInitScript((token: string) => {
    window.localStorage.setItem('mv_admin_token', token)
  }, cuerpo.token)
  return cuerpo.token
}

test('la lista de 5.000 recuerdos se virtualiza y muestra atributos dinámicos', async ({
  page
}) => {
  const token = await entrarComoFamiliar(page)
  // Los 5.000 recuerdos sembrados son de la persona de demostración: se fija
  // explícitamente porque otras pruebas crean personas y el panel elige la
  // primera del listado cuando no hay ninguna seleccionada.
  await seleccionarPersonaDeDemostracion(page, token)
  await page.goto('/admin/recuerdos')
  await expect(page.getByText('50 recuerdos cargados')).toBeVisible({ timeout: 30000 })

  const filas = await page.getByRole('listitem').count()
  expect(filas).toBeLessThan(50)
  expect(filas).toBeGreaterThan(3)

  const contenedor = page.getByRole('list', { name: 'Recuerdos' })
  await contenedor.evaluate((elemento) => {
    elemento.scrollTop = elemento.scrollHeight / 2
  })
  await page.waitForTimeout(400)
  const filasTrasScroll = await page.getByRole('listitem').count()
  expect(filasTrasScroll).toBeLessThan(60)

  await page.getByRole('listitem').first().click()
  await expect(page.getByText('Detalle')).toBeVisible()
  await expect(page.getByText('Fecha aproximada')).toBeVisible()
})

test('un atributo nuevo (lugar) se renderiza solo con configuración', async ({ page }) => {
  const token = await entrarComoFamiliar(page)
  const respuestaConfig = await page.request.get('/api/v1/admin/config', {
    headers: { authorization: `Bearer ${token}` }
  })
  const config = (await respuestaConfig.json()) as {
    esquema: { properties: Record<string, unknown> }
    tipos: unknown[]
    etapas: unknown[]
    limites: unknown
    demo: boolean
  }
  config.esquema.properties['lugar'] = {
    type: 'string',
    maxLength: 200,
    'x-label': 'Lugar',
    'x-order': 9
  }
  await page.route('**/api/v1/admin/config', (ruta) =>
    ruta.fulfill({ json: config })
  )

  const recuerdo = {
    id: '11111111-1111-4111-8111-111111111111',
    personaId: '22222222-2222-4222-8222-222222222222',
    sesionId: null,
    turnoId: null,
    capituloId: null,
    tipo: 'anecdota',
    titulo: 'El patio de la calle de la Fuente',
    atributos: {
      titulo: 'El patio de la calle de la Fuente',
      descripcion: 'El limonero daba sombra a la pileta.',
      etapa: 'infancia',
      lugar: 'Calle de la Fuente, número 3'
    },
    erroresValidacion: [],
    esquemaVersion: 'v1',
    estado: 'listo',
    sensibilidad: 'normal',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
  await page.route('**/api/v1/admin/personas/*/recuerdos?*', (ruta) =>
    ruta.fulfill({
      json: { items: [recuerdo], siguienteCursor: null, tieneMas: false }
    })
  )

  await page.goto('/admin/recuerdos')
  await expect(page.getByText('El patio de la calle de la Fuente')).toBeVisible({ timeout: 20000 })
  await page.getByRole('listitem').first().click()
  await expect(page.getByText('Lugar')).toBeVisible()
  await expect(page.getByText('Calle de la Fuente, número 3')).toBeVisible()
})


test('un tipo nuevo (receta) usa su renderizador y muestra ingredientes y pasos', async ({
  page
}) => {
  const token = await entrarComoFamiliar(page)
  const respuestaConfig = await page.request.get('/api/v1/admin/config', {
    headers: { authorization: `Bearer ${token}` }
  })
  const config = (await respuestaConfig.json()) as {
    esquema: { properties: Record<string, unknown> }
    tipos: Array<Record<string, unknown>>
    etapas: unknown[]
    limites: unknown
    demo: boolean
  }
  config.tipos.push({
    id: 'receta',
    etiqueta: 'Receta de casa',
    descripcion: 'Una receta y la historia que hay detrás.',
    camposObligatorios: ['titulo', 'descripcion', 'ingredientes', 'pasos'],
    camposOpcionales: ['fecha', 'etiquetas'],
    plantillaCapitulo: { titulo: '{{titulo}}', cuerpo: '{{descripcion}}' }
  })
  await page.route('**/api/v1/admin/config', (ruta) => ruta.fulfill({ json: config }))

  const receta = {
    id: '55555555-5555-4555-8555-555555555555',
    personaId: '22222222-2222-4222-8222-222222222222',
    sesionId: null,
    turnoId: null,
    capituloId: null,
    tipo: 'receta',
    titulo: 'Arroz con pollo de la abuela',
    atributos: {
      titulo: 'Arroz con pollo de la abuela',
      descripcion: 'Se hacía los domingos para toda la familia.',
      etapa: 'adultez',
      ingredientes: ['Arroz', 'Pollo', 'Azafrán'],
      pasos: ['Sofríe el pollo', 'Añade el arroz', 'Deja reposar']
    },
    erroresValidacion: [],
    esquemaVersion: 'v1',
    estado: 'listo',
    sensibilidad: 'normal',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z'
  }
  await page.route('**/api/v1/admin/personas/*/recuerdos?*', (ruta) =>
    ruta.fulfill({ json: { items: [receta], siguienteCursor: null, tieneMas: false } })
  )

  await page.goto('/admin/recuerdos')
  await expect(page.getByText('Arroz con pollo de la abuela')).toBeVisible({ timeout: 20000 })
  await page.getByRole('listitem').first().click()
  await expect(page.getByText('Ingredientes')).toBeVisible()
  await expect(page.getByText('Azafrán')).toBeVisible()
  await expect(page.getByText('Pasos')).toBeVisible()
  await expect(page.getByText('Deja reposar')).toBeVisible()
})
