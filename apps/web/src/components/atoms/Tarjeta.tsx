import type { ReactNode } from 'react'

export function Tarjeta({
  children,
  className = ''
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-2xl border border-stone-200 bg-white p-4 shadow-sm ${className}`}>
      {children}
    </section>
  )
}

export function Etiqueta({
  children,
  tono = 'neutral'
}: {
  children: ReactNode
  tono?: 'neutral' | 'exito' | 'alerta' | 'error'
}) {
  const estilos: Record<string, string> = {
    neutral: 'bg-stone-100 text-stone-800',
    exito: 'bg-tealClaro text-teal',
    alerta: 'bg-amber-100 text-amber-900',
    error: 'bg-red-100 text-error'
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-[16px] font-semibold ${estilos[tono]}`}
    >
      {children}
    </span>
  )
}

export function Estado({
  cargando,
  error,
  vacio,
  mensajeVacio = 'Todavía no hay nada aquí.',
  onReintentar,
  children
}: {
  cargando?: boolean
  error?: string | null
  vacio?: boolean
  mensajeVacio?: string
  onReintentar?: () => void
  children?: ReactNode
}) {
  if (cargando) {
    return (
      <p className="rounded-xl bg-stone-100 p-4 text-[18px]" role="status">
        Cargando…
      </p>
    )
  }
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4" role="alert">
        <p className="text-[18px] font-semibold text-error">{error}</p>
        {onReintentar ? (
          <button
            type="button"
            onClick={onReintentar}
            className="mt-3 min-h-[48px] rounded-xl bg-error px-4 text-[18px] font-semibold text-white"
          >
            Reintentar
          </button>
        ) : null}
      </div>
    )
  }
  if (vacio) {
    return <p className="rounded-xl bg-stone-100 p-4 text-[18px]">{mensajeVacio}</p>
  }
  return <>{children}</>
}
