import type { ReactNode } from 'react'
import { Icono, type NombreIcono } from './Icono'

/**
 * Superficie base: una hoja de papel con filete. `destacada` la eleva un poco
 * para las secciones que piden atención; `llana` la deja plana para listas.
 */
export function Tarjeta({
  children,
  className = '',
  titulo,
  kicker,
  icono,
  variante = 'papel'
}: {
  children: ReactNode
  className?: string
  titulo?: ReactNode
  kicker?: string
  icono?: NombreIcono
  variante?: 'papel' | 'destacada' | 'llana'
}) {
  const superficie =
    variante === 'llana'
      ? 'rounded-2xl border border-linea bg-papelAlto/60'
      : variante === 'destacada'
        ? 'papel-alto papel-alto--destacado'
        : 'papel-alto'
  return (
    <section className={`${superficie} p-5 sm:p-6 ${className}`}>
      {kicker || titulo ? (
        <header className="mb-4">
          {kicker ? <p className="eyebrow mb-1">{kicker}</p> : null}
          {titulo ? (
            <h2 className="flex items-center gap-2.5 text-[22px] font-bold leading-tight text-tinta">
              {icono ? (
                <span className="text-terracota" aria-hidden="true">
                  <Icono nombre={icono} tamano={22} />
                </span>
              ) : null}
              {titulo}
            </h2>
          ) : null}
        </header>
      ) : null}
      {children}
    </section>
  )
}

export function Etiqueta({
  children,
  tono = 'neutral',
  punto = false
}: {
  children: ReactNode
  tono?: 'neutral' | 'exito' | 'alerta' | 'error'
  punto?: boolean
}) {
  const estilos: Record<string, string> = {
    neutral: 'bg-papelHondo text-tintaSuave border-linea',
    exito: 'bg-tealClaro text-teal border-[#C9DED1]',
    alerta: 'bg-[#F7EDD8] text-ambar border-[#E8D6AC]',
    error: 'bg-[#F7E3E1] text-error border-[#E7C4C0]'
  }
  const puntoColor: Record<string, string> = {
    neutral: 'punto--ambar',
    exito: 'punto--verde',
    alerta: 'punto--ambar',
    error: 'punto--error'
  }
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-0.5 text-[14px] font-bold ${estilos[tono]}`}
    >
      {punto ? <span className={`punto ${puntoColor[tono]}`} aria-hidden="true" /> : null}
      {children}
    </span>
  )
}

/** Bloque de carga: esqueleto con la forma del contenido, no un texto suelto. */
export function Esqueleto({ lineas = 3 }: { lineas?: number }) {
  return (
    <div role="status" aria-label="Cargando" className="space-y-3">
      <div className="esqueleto h-6 w-2/5" />
      {Array.from({ length: lineas }).map((_, indice) => (
        <div
          key={indice}
          className="esqueleto h-4"
          style={{ width: `${92 - indice * 12}%` }}
        />
      ))}
    </div>
  )
}

export function EstadoVacio({
  icono = 'libro',
  titulo,
  children
}: {
  icono?: NombreIcono
  titulo: string
  children?: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-dashed border-linea bg-papelAlto/50 px-5 py-8 text-center">
      <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-papelHondo text-terracota">
        <Icono nombre={icono} tamano={26} />
      </span>
      <p className="text-[18px] font-bold text-tinta">{titulo}</p>
      {children ? <div className="mt-1 text-[16px] text-tintaSuave">{children}</div> : null}
    </div>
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
      <div className="papel-alto p-6">
        <Esqueleto lineas={4} />
      </div>
    )
  }
  if (error) {
    return (
      <div
        className="rounded-2xl border border-[#E7C4C0] bg-[#F9EAE8] p-5"
        role="alert"
      >
        <p className="flex items-start gap-2 text-[18px] font-bold text-error">
          <Icono nombre="nube" tamano={22} className="mt-0.5 shrink-0" />
          {error}
        </p>
        {onReintentar ? (
          <button
            type="button"
            onClick={onReintentar}
            className="boton boton--secundario mt-3 min-h-[48px] px-4 text-[17px]"
          >
            Reintentar
          </button>
        ) : null}
      </div>
    )
  }
  if (vacio) {
    return <EstadoVacio titulo={mensajeVacio} />
  }
  return <>{children}</>
}