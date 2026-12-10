'use client'

import { useRef } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { RecuerdoDTO } from '@memoria-viva/shared'
import { Etiqueta } from '../atoms/Tarjeta'
import { formatearFecha } from '../../lib/formato'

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
    estimateSize: () => 96,
    overscan: 6
  })

  return (
    <div
      ref={contenedor}
      className="h-[62vh] overflow-y-auto rounded-2xl border border-stone-200"
      role="list"
      aria-label="Recuerdos"
    >
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((fila) => {
          const recuerdo = items[fila.index]
          if (!recuerdo) return null
          return (
            <button
              key={recuerdo.id}
              type="button"
              role="listitem"
              onClick={() => onSeleccionar(recuerdo)}
              className={`absolute left-0 top-0 flex w-full flex-col items-start gap-1 border-b border-stone-100 px-4 py-3 text-left transition-colors hover:bg-tealClaro ${
                seleccionadoId === recuerdo.id ? 'bg-tealClaro' : 'bg-white'
              }`}
              style={{ height: fila.size, transform: `translateY(${fila.start}px)` }}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <span className="truncate text-[18px] font-semibold">{recuerdo.titulo}</span>
                <Etiqueta tono={recuerdo.estado === 'listo' ? 'exito' : 'alerta'}>
                  {recuerdo.estado === 'listo' ? 'Listo' : 'Revisar'}
                </Etiqueta>
              </span>
              <span className="text-[15px] text-stone-600">
                {recuerdo.tipo} · {formatearFecha(recuerdo.createdAt)}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
