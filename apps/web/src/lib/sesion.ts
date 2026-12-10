'use client'

import { useEffect, useState } from 'react'
import { api } from './api'

export interface SesionFamiliar {
  familiarId: string
  nombre: string
  email: string
  rol: 'admin' | 'editor' | 'lector'
}

let cache: SesionFamiliar | null = null
let enCurso: Promise<SesionFamiliar> | null = null

/**
 * Quién está mirando el panel. El rol lo decide el servidor; la interfaz solo
 * esconde lo que la API rechazaría igualmente. La sesión se pide una vez y se
 * recuerda mientras dure la página.
 */
export function useSesion(): { familiar: SesionFamiliar | null; soloLectura: boolean } {
  const [familiar, setFamiliar] = useState<SesionFamiliar | null>(cache)

  useEffect(() => {
    if (familiar) return
    if (!enCurso) {
      enCurso = api<{ familiar: SesionFamiliar }>('/api/v1/auth/sesion').then((r) => {
        cache = r.familiar
        return r.familiar
      })
    }
    let vivo = true
    enCurso
      .then((f) => {
        if (vivo) setFamiliar(f)
      })
      .catch(() => {
        enCurso = null
      })
    return () => {
      vivo = false
    }
  }, [familiar])

  return { familiar, soloLectura: familiar?.rol === 'lector' }
}