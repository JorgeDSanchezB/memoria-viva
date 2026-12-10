import { expect, type Page } from '@playwright/test'

export const ADMIN_EMAIL = 'familia@memoriaviva.local'
export const ADMIN_PASSWORD = 'familiar-demo-2026'

export async function loginAdmin(page: Page): Promise<string> {
  const token = await tokenAdminApi(page)
  // El login deja la sesión en una cookie HttpOnly del contexto del navegador
  // (`page.request` comparte el tarro de cookies): no se guarda nada en
  // localStorage.
  await page.goto('/admin')
  await expect(page.getByText('Accesos rápidos')).toBeVisible({ timeout: 30000 })
  return token
}

/**
 * Token para los helpers que llaman a la API con `Authorization: Bearer`.
 * El navegador de la familia no lo usa: su sesión va en la cookie.
 */
export async function tokenAdminApi(page: Page): Promise<string> {
  const respuesta = await page.request.post('/api/v1/auth/login', {
    data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }
  })
  if (respuesta.status() !== 200) {
    throw new Error(`Login falló: ${respuesta.status()} ${await respuesta.text()}`)
  }
  return ((await respuesta.json()) as { token: string }).token
}

/** Crea una persona por API para no tocar la persona sembrada de las demás pruebas. */
export async function crearPersona(
  page: Page,
  token: string,
  nombre: string
): Promise<string> {
  const respuesta = await page.request.post('/api/v1/admin/personas', {
    headers: { authorization: `Bearer ${token}` },
    data: { nombre }
  })
  expect(respuesta.status()).toBe(201)
  const cuerpo = (await respuesta.json()) as { id: string }
  return cuerpo.id
}

export async function crearRecuerdo(
  page: Page,
  token: string,
  personaId: string,
  atributos: Record<string, unknown>
): Promise<void> {
  const respuesta = await page.request.post(
    `/api/v1/admin/personas/${personaId}/recuerdos`,
    {
      headers: { authorization: `Bearer ${token}` },
      data: { tipo: 'anecdota', atributos }
    }
  )
  expect(respuesta.status()).toBe(201)
  const cuerpo = (await respuesta.json()) as { validacion: { ok: boolean } }
  expect(cuerpo.validacion.ok).toBe(true)
}

/** Deja seleccionada la persona indicada antes de cargar una página del panel. */
export async function activarPersona(page: Page, personaId: string): Promise<void> {
  await page.addInitScript((id) => {
    window.localStorage.setItem('mv_persona_activa', id)
  }, personaId)
}

/**
 * Deja seleccionada la persona sembrada, sin depender del orden del listado.
 * Se siembra con addInitScript y no con evaluate: así funciona aunque la
 * página todavía no se haya cargado, como cuando solo se pidió el token.
 */
export async function seleccionarPersonaDeDemostracion(page: Page, token: string): Promise<void> {
  const respuesta = await page.request.get('/api/v1/admin/personas?limit=50', {
    headers: { authorization: `Bearer ${token}` }
  })
  const cuerpo = (await respuesta.json()) as { items: Array<{ id: string; nombre: string }> }
  const sembrada = cuerpo.items.find((p) => p.nombre.startsWith('María del Carmen'))
  if (!sembrada) throw new Error('No se encontró la persona de demostración.')
  await page.addInitScript((id) => {
    window.localStorage.setItem('mv_persona_activa', id)
  }, sembrada.id)
}

/** Borra una persona creada por la prueba para no contaminar otros specs. */
export async function borrarPersona(
  page: Page,
  token: string,
  personaId: string,
  nombre: string
): Promise<void> {
  await page.request.delete(`/api/v1/admin/personas/${personaId}`, {
    headers: { authorization: `Bearer ${token}` },
    data: { confirmacion: `BORRAR ${nombre}` }
  })
}
