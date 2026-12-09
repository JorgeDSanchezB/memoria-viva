'use client'

import { useEffect, useState } from 'react'
import type { PersonaDTO } from '@memoria-viva/shared'
import { api } from '../../lib/api'
import { elegirPersona, guardarPersonaActiva } from '../../lib/persona'

/**
 * Selector de la persona que se está acompañando. Con una sola persona no se
 * muestra: sería ruido.
 */
export function SelectorPersona() {
  const [personas, setPersonas] = useState<PersonaDTO[]>([])
  const [activa, setActiva] = useState<string>('')

  useEffect(() => {
    let vigente = true
    void api<{ items: PersonaDTO[] }>('/api/v1/admin/personas?limit=50')
      .then((pagina) => {
        if (!vigente) return
        setPersonas(pagina.items)
        const elegida = elegirPersona(pagina.items)
        if (elegida) setActiva(elegida.id)
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  }, [])

  if (personas.length < 2) return null

  return (
    <label className="flex items-center gap-2 text-[16px] font-semibold text-tinta">
      <span className="sr-only">Persona acompañada</span>
      <select
        aria-label="Persona acompañada"
        value={activa}
        onChange={(evento) => {
          guardarPersonaActiva(evento.target.value)
          setActiva(evento.target.value)
          // Recarga para que todas las páginas del panel usen la nueva persona.
          window.location.reload()
        }}
        className="min-h-[48px] rounded-xl border-2 border-stone-300 bg-white px-3 text-[17px]"
      >
        {personas.map((persona) => (
          <option key={persona.id} value={persona.id}>
            {persona.nombre}
          </option>
        ))}
      </select>
    </label>
  )
}
