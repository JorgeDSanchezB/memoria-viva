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
      className="h-[58vh] overflow-y-auto rounded-2xl border border-linea bg-papelAlto"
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
                className={`flex h-full w-full flex-col items-start gap-1.5 border-b border-linea/70 border-l-4 px-4 py-3 text-left transition-colors ${
                  elegido
                    ? 'border-l-teal bg-tealClaro'
                    : 'border-l-transparent hover:bg-papelHondo'
                }`}
              >
                <span className="flex w-full items-start justify-between gap-3">
                  <span className="line-clamp-2 text-[17px] font-bold leading-snug text-tinta">
                    {recuerdo.titulo}
                  </span>
                  <Etiqueta tono={recuerdo.estado === 'listo' ? 'exito' : 'alerta'} punto>
                    {recuerdo.estado === 'listo' ? 'Listo' : 'Revisar'}
                  </Etiqueta>
                </span>
                <span className="text-[16px] text-tintaSuave">
                  {recuerdo.tipo} · {formatearFecha(recuerdo.createdAt)}
                </span>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}