'use client'

import { useCallback, useEffect, useState } from 'react'

export interface EstadoCarga<T> {
  datos: T | null
  cargando: boolean
  error: string | null
  recargar: () => void
}

/**
 * Carga datos del servidor con estados explícitos. El servidor es la fuente de
 * verdad; no hay caché global ni librería de estado.
 */
export function useCarga<T>(
  cargador: () => Promise<T>,
  dependencias: unknown[] = []
): EstadoCarga<T> {
  const [datos, setDatos] = useState<T | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [contador, setContador] = useState(0)

  const recargar = useCallback(() => setContador((c) => c + 1), [])

  useEffect(() => {
    let vivo = true
    setCargando(true)
    setError(null)
    cargador()
      .then((resultado) => {
        if (vivo) setDatos(resultado)
      })
      .catch((motivo: unknown) => {
        if (vivo) {
          setError(
            motivo instanceof Error
              ? motivo.message
              : 'No se pudo cargar la información. Inténtalo de nuevo.'
          )
        }
      })
      .finally(() => {
        if (vivo) setCargando(false)
      })
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contador, ...dependencias])

  return { datos, cargando, error, recargar }
}
