'use client'

import { useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { RecuerdoDTO } from '@memoria-viva/shared'
import { Etiqueta } from '../atoms/Tarjeta'
import { formatearFecha } from '../../lib/formato'

/**
 * Lista virtualizada: con 5.000 recuerdos solo se monta lo visible. La fila es
 * un `button` de verdad dentro de un `li`, no un botón con `role="listitem"`
 * (un rol explícito anularía el implícito y el lector de pantalla dejaría de
 * anunciarlo como operable).
 */
export function ListaRecuerdosVirtual({
  items,
  onSeleccionar,
  seleccionadoId
}: {
  items: RecuerdoDTO[]
  onSeleccionar: (recuerdo: RecuerdoDTO) => void
  seleccionadoId?: string | null
}) {
  const contenedor = useRef<HTMLDivElement>(null)
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => contenedor.current,
    estimateSize: () => 112,
    overscan: 6
  })

  return (
    <div
      ref={contenedor}
      className="h-[58vh] overflow-y-auto rounded-2xl border border-linea bg-papelAlto shadow-papel"
      role="list"
      aria-label="Recuerdos"
    >
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((fila) => {
          const recuerdo = items[fila.index]
          if (!recuerdo) return null
          const elegido = seleccionadoId === recuerdo.id
          return (
            <div
              key={recuerdo.id}
              role="listitem"
              className="absolute left-0 top-0 w-full"
              style={{ height: fila.size, transform: `translateY(${fila.start}px)` }}
            >
              <button
                type="button"
                onClick={() => onSeleccionar(recuerdo)}
                aria-current={elegido ? 'true' : undefined}
                className={`flex h-full w-full items-start gap-3 border-b border-linea/70 border-l-[3px] px-4 py-3.5 text-left transition-colors ${
                  elegido
                    ? 'border-l-teal bg-tealClaro'
                    : 'border-l-transparent hover:bg-papelHondo/70'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[17px] font-bold leading-snug text-tinta">
                    {recuerdo.titulo}
                  </span>
                  <span className="mt-2 flex flex-wrap items-center gap-2 text-[15px] text-tintaSuave">
                    <span className="rounded border border-linea bg-papelHondo/70 px-1.5 py-[1px] text-[11px] font-bold uppercase tracking-[0.08em] text-tintaTenue">
                      {recuerdo.tipo}
                    </span>
                    <span>{formatearFecha(recuerdo.createdAt)}</span>
                  </span>
                </span>
                <Etiqueta tono={recuerdo.estado === 'listo' ? 'exito' : 'alerta'} punto>
                  {recuerdo.estado === 'listo' ? 'Listo' : 'Revisar'}
                </Etiqueta>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}