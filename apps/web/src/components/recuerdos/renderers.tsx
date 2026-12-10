'use client'

import { useMemo, type ComponentType } from 'react'
import type { RecuerdoDTO, EsquemaRecuerdosDTO, TipoRecuerdoDTO } from '@memoria-viva/shared'
import { Etiqueta } from '../atoms/Tarjeta'
import { formatearFecha, formatearValor } from '../../lib/formato'
import { tokenAdmin } from '../../lib/api'

/** Foto del recuerdo. El token va en la URL porque <img> no envía cabeceras. */
export function FotoRecuerdo({ refFoto }: { refFoto: string }) {
  const token = tokenAdmin()
  if (!token) return null
  const [personaId, archivo] = refFoto.split('/')
  if (!personaId || !archivo) return null
  return (
    <figure className="overflow-hidden rounded-2xl border border-stone-200 bg-stone-50">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={`/api/v1/fotos/${encodeURIComponent(personaId)}/${encodeURIComponent(archivo)}?t=${encodeURIComponent(token)}`}
        alt="Foto del recuerdo"
        className="max-h-80 w-full object-cover"
        loading="lazy"
      />
    </figure>
  )
}

export interface RendererProps {
  recuerdo: RecuerdoDTO
  esquema: EsquemaRecuerdosDTO
}

/**
 * Renderizador genérico: itera el esquema versionado, no campos fijos.
 * Un atributo añadido por configuración aparece sin tocar este componente.
 */
export function RecuerdoGenerico({
  recuerdo,
  esquema,
  omitir = []
}: RendererProps & { omitir?: string[] }) {
  const propiedades = useMemo(
    () =>
      Object.entries(esquema.properties).sort(
        (a, b) => (a[1]['x-order'] ?? 50) - (b[1]['x-order'] ?? 50)
      ),
    [esquema]
  )
  const conocidos = new Set(Object.keys(esquema.properties))
  const desconocidos = Object.keys(recuerdo.atributos).filter((k) => !conocidos.has(k))

  return (
    <div className="space-y-3">
      {recuerdo.atributos.descripcion ? (
        <p className="whitespace-pre-wrap text-[18px] leading-relaxed">
          {String(recuerdo.atributos.descripcion)}
        </p>
      ) : null}

      {esquema.properties.foto?.['x-tipo'] === 'imagen' &&
      typeof recuerdo.atributos.foto === 'string' &&
      recuerdo.atributos.foto ? (
        <FotoRecuerdo refFoto={recuerdo.atributos.foto} />
      ) : null}

      <dl className="grid gap-3 sm:grid-cols-2">
        {propiedades.map(([clave, definicion]) => {
          if (clave === 'titulo' || clave === 'descripcion' || clave === 'etapa') return null
          if (definicion['x-tipo'] === 'imagen') return null
          if (omitir.includes(clave)) return null
          if (!(clave in recuerdo.atributos)) return null
          const valor = recuerdo.atributos[clave]
          if (valor === undefined || valor === '' || (Array.isArray(valor) && valor.length === 0)) {
            return null
          }
          return (
            <div key={clave} className="rounded-xl bg-stone-50 p-3">
              <dt className="text-[15px] font-semibold uppercase tracking-wide text-stone-600">
                {definicion['x-label'] ?? clave}
              </dt>
              <dd className="mt-1 whitespace-pre-wrap text-[18px]">
                {formatearValor(valor)}
              </dd>
            </div>
          )
        })}
      </dl>

      {desconocidos.length > 0 ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-[16px] text-amber-900">
          Campos sin esquema que la familia debe revisar: {desconocidos.join(', ')}.
        </p>
      ) : null}
    </div>
  )
}

/** Renderizador específico para recetas: añade listas de ingredientes y pasos. */
export function RecetaRecuerdo({ recuerdo, esquema }: RendererProps) {
  const ingredientes = recuerdo.atributos.ingredientes
  const pasos = recuerdo.atributos.pasos
  return (
    <div className="space-y-4">
      <RecuerdoGenerico
        recuerdo={recuerdo}
        esquema={esquema}
        omitir={['ingredientes', 'pasos']}
      />
      {Array.isArray(ingredientes) && ingredientes.length > 0 ? (
        <div>
          <h4 className="text-[16px] font-semibold uppercase tracking-wide text-stone-600">
            {esquema.properties.ingredientes?.['x-label'] ?? 'Ingredientes'}
          </h4>
          <ul className="mt-2 list-disc space-y-1 pl-6 text-[18px]">
            {ingredientes.map((item, i) => (
              <li key={`${recuerdo.id}-ing-${i}`}>{String(item)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {Array.isArray(pasos) && pasos.length > 0 ? (
        <div>
          <h4 className="text-[16px] font-semibold uppercase tracking-wide text-stone-600">
            {esquema.properties.pasos?.['x-label'] ?? 'Pasos'}
          </h4>
          <ol className="mt-2 list-decimal space-y-1 pl-6 text-[18px]">
            {pasos.map((paso, i) => (
              <li key={`${recuerdo.id}-paso-${i}`}>{String(paso)}</li>
            ))}
          </ol>
        </div>
      ) : null}
    </div>
  )
}

const registro: Record<string, ComponentType<RendererProps>> = {
  anecdota: RecuerdoGenerico,
  persona: RecuerdoGenerico,
  objeto: RecuerdoGenerico,
  carta: RecuerdoGenerico,
  receta: RecetaRecuerdo
}

export function RecuerdoRenderer({
  recuerdo,
  esquema,
  tipos
}: RendererProps & { tipos: TipoRecuerdoDTO[] }) {
  const Componente = registro[recuerdo.tipo] ?? RecuerdoGenerico
  const tipo = tipos.find((t) => t.id === recuerdo.tipo)
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Etiqueta>{tipo?.etiqueta ?? recuerdo.tipo}</Etiqueta>
        {recuerdo.sensibilidad === 'intimo' ? <Etiqueta tono="alerta">Íntimo</Etiqueta> : null}
        <Etiqueta tono={recuerdo.estado === 'listo' ? 'exito' : 'alerta'}>
          {recuerdo.estado === 'listo'
            ? 'Listo'
            : recuerdo.estado === 'requiere_revision'
              ? 'Para revisar'
              : recuerdo.estado === 'excluido'
                ? 'Excluido'
                : 'Borrador'}
        </Etiqueta>
        <span className="text-[15px] text-stone-600">{formatearFecha(recuerdo.createdAt)}</span>
      </div>
      <h3 className="text-[24px] font-bold leading-tight">{recuerdo.titulo}</h3>
      <div className="mt-3">
        <Componente recuerdo={recuerdo} esquema={esquema} />
      </div>
      {recuerdo.erroresValidacion.length > 0 ? (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <p className="font-semibold text-amber-900">Hay que revisar este recuerdo:</p>
          <ul className="mt-2 list-disc pl-6 text-[16px]">
            {recuerdo.erroresValidacion.map((error, i) => (
              <li key={`${recuerdo.id}-err-${i}`}>{error}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
