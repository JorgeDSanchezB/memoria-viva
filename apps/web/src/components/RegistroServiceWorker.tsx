'use client'

import { useEffect } from 'react'

/**
 * Registra el service worker solo en producción y solo si el navegador lo
 * admite. En desarrollo molestaría más que ayudaría: las copias esconderían
 * los cambios mientras se programa.
 */
export default function RegistroServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return

    // Solo se recarga si ya había un service worker al abrir la página: así la
    // primera instalación no interrumpe una conversación a medias.
    const yaControlada = navigator.serviceWorker.controller !== null
    let recargando = false
    const alCambiarControl = () => {
      if (!yaControlada || recargando) return
      recargando = true
      window.location.reload()
    }

    navigator.serviceWorker.addEventListener('controllerchange', alCambiarControl)
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Sin service worker la web funciona igual: no se avisa a la familia.
    })

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', alCambiarControl)
    }
  }, [])

  return null
}
