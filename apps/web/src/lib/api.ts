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

export const CLAVE_TOKEN_ADMIN = 'mv_admin_token'
export const CLAVE_TOKEN_DISPOSITIVO = 'mv_dispositivo_token'

export function tokenAdmin(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(CLAVE_TOKEN_ADMIN)
}

export function tokenDispositivo(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(CLAVE_TOKEN_DISPOSITIVO)
}

export function guardarTokenAdmin(token: string): void {
  window.localStorage.setItem(CLAVE_TOKEN_ADMIN, token)
}

export function guardarTokenDispositivo(token: string): void {
  window.localStorage.setItem(CLAVE_TOKEN_DISPOSITIVO, token)
  window.sessionStorage.setItem(CLAVE_TOKEN_DISPOSITIVO, token)
}

export function borrarTokenAdmin(): void {
  window.localStorage.removeItem(CLAVE_TOKEN_ADMIN)
}

interface OpcionesPeticion {
  metodo?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  cuerpo?: unknown
  /** Envía el cuerpo como multipart/form-data (audio binario). */
  formulario?: FormData
  token?: string | null
  raw?: boolean
}

export async function api<T>(ruta: string, opciones: OpcionesPeticion = {}): Promise<T> {
  const cabeceras: Record<string, string> = {}
  const esFormulario = opciones.formulario !== undefined
  if (opciones.cuerpo !== undefined && !esFormulario) cabeceras['content-type'] = 'application/json'
  const token = opciones.token === undefined ? tokenAdmin() : opciones.token
  if (token) cabeceras.authorization = `Bearer ${token}`
  const respuesta = await fetch(ruta, {
    method: opciones.metodo ?? 'GET',
    headers: cabeceras,
    body: esFormulario
      ? opciones.formulario
      : opciones.cuerpo !== undefined
        ? JSON.stringify(opciones.cuerpo)
        : undefined
  })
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

export async function descargarConToken(
  ruta: string,
  token: string
): Promise<{ blob: Blob; nombre: string; tipo: string }> {
  const respuesta = await fetch(ruta, { headers: { authorization: `Bearer ${token}` } })
  if (!respuesta.ok) throw new ApiError(respuesta.status, 'peticion', 'No se pudo descargar.')
  const disposicion = respuesta.headers.get('content-disposition') ?? ''
  const coincide = disposicion.match(/filename="([^"]+)"/)
  return {
    blob: await respuesta.blob(),
    nombre: coincide?.[1] ?? 'exportacion',
    tipo: respuesta.headers.get('content-type') ?? 'application/octet-stream'
  }
}
