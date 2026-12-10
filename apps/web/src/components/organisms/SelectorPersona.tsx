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
    <label className="flex items-center gap-2">
      <span className="eyebrow hidden text-[10px] sm:inline">Acompañas a</span>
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
        className="min-h-[44px] rounded-xl border border-linea bg-papelAlto px-3 text-[16px] font-bold text-tinta shadow-papel transition-colors hover:border-tinta/30 focus:border-teal focus:outline-none"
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