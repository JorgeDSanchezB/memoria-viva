const CLAVE_PERSONA_ACTIVA = 'mv_persona_activa'

export function leerPersonaActiva(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(CLAVE_PERSONA_ACTIVA)
}

export function guardarPersonaActiva(id: string): void {
  window.localStorage.setItem(CLAVE_PERSONA_ACTIVA, id)
}

/**
 * Elige la persona sobre la que trabaja el panel: la última seleccionada si
 * sigue existiendo, y si no la primera. Evita que el panel muestre siempre a
 * la primera persona cuando la familia acompaña a más de una.
 */
export function elegirPersona<T extends { id: string }>(personas: T[]): T | undefined {
  if (personas.length === 0) return undefined
  const guardada = leerPersonaActiva()
  return personas.find((p) => p.id === guardada) ?? personas[0]
}
