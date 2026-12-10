import type { ProblemaDTO } from '@memoria-viva/shared'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly problema: ProblemaDTO | null

  constructor(
    status: number,
    code: string,
    mensaje: string,
    problema: ProblemaDTO | null = null
  ) {
    super(mensaje)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.problema = problema
  }
}

/**
 * El token del panel ya no vive en el navegador: viaja en una cookie HttpOnly
 * que el JavaScript no puede leer. Por eso aquí no hay nada que guardar ni que
 * borrar: `fetch` manda la cookie sola en las peticiones al mismo origen.
 */
function redirigirAlLogin(): void {
  if (typeof window === 'undefined') return
  if (!window.location.pathname.startsWith('/admin')) return
  if (window.location.pathname.startsWith('/admin/login')) return
  window.location.assign('/admin/login')
}

interface OpcionesPeticion {
  metodo?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  cuerpo?: unknown
  /** Envía el cuerpo como multipart/form-data (audio binario). */
  formulario?: FormData
  raw?: boolean
}

async function pedir(
  ruta: string,
  opciones: OpcionesPeticion = {}
): Promise<Response> {
  const cabeceras: Record<string, string> = {}
  const esFormulario = opciones.formulario !== undefined
  if (opciones.cuerpo !== undefined && !esFormulario) cabeceras['content-type'] = 'application/json'
  return fetch(ruta, {
    method: opciones.metodo ?? 'GET',
    headers: cabeceras,
    // Same-origin incluye la cookie de sesión; nunca se envía a otro sitio.
    credentials: 'same-origin',
    body: esFormulario
      ? opciones.formulario
      : opciones.cuerpo !== undefined
        ? JSON.stringify(opciones.cuerpo)
        : undefined
  })
}

export async function api<T>(ruta: string, opciones: OpcionesPeticion = {}): Promise<T> {
  const respuesta = await pedir(ruta, opciones)
  if (opciones.raw) {
    if (!respuesta.ok) throw new ApiError(respuesta.status, 'peticion', 'No se pudo descargar.')
    return respuesta as unknown as T
  }
  if (respuesta.status === 204) return undefined as unknown as T
  const texto = await respuesta.text()
  let cuerpo: unknown = null
  try {
    cuerpo = texto ? JSON.parse(texto) : null
  } catch {
    cuerpo = null
  }
  if (!respuesta.ok) {
    if (respuesta.status === 401) redirigirAlLogin()
    const problema = cuerpo as ProblemaDTO | null
    throw new ApiError(
      respuesta.status,
      problema?.code ?? 'peticion',
      problema?.detail ?? 'Ha ocurrido un error. Inténtalo de nuevo.',
      problema
    )
  }
  return cuerpo as T
}

/** Descarga un binario (libro o exportación) con la sesión de la cookie. */
export async function descargar(
  ruta: string
): Promise<{ blob: Blob; nombre: string; tipo: string }> {
  const respuesta = await pedir(ruta)
  if (!respuesta.ok) {
    if (respuesta.status === 401) redirigirAlLogin()
    throw new ApiError(respuesta.status, 'peticion', 'No se pudo descargar.')
  }
  const disposicion = respuesta.headers.get('content-disposition') ?? ''
  const coincide = disposicion.match(/filename="([^"]+)"/)
  return {
    blob: await respuesta.blob(),
    nombre: coincide?.[1] ?? 'exportacion',
    tipo: respuesta.headers.get('content-type') ?? 'application/octet-stream'
  }
}