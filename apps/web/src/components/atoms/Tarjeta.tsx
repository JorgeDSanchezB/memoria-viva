import type { ReactNode } from 'react'
import { Icono, type NombreIcono } from './Icono'

/**
 * Hoja de papel: la superficie base del panel.
 *
 * `papel` es la hoja normal; `destacada` la levanta un punto para la sección
 * que pide atención; `llana` la deja plana dentro de otra hoja; `regla` la
 * convierte en una sección de libro, sin caja, separada por un filete grueso.
 */
export function Tarjeta({
  children,
  id,
  className = '',
  titulo,
  kicker,
  icono,
  accion,
  variante = 'papel'
}: {
  children: ReactNode
  id?: string
  className?: string
  titulo?: ReactNode
  kicker?: string
  icono?: NombreIcono
  accion?: ReactNode
  variante?: 'papel' | 'destacada' | 'llana' | 'regla'
}) {
  const superficie =
    variante === 'regla'
      ? 'hoja--regla pt-4'
      : variante === 'llana'
        ? 'rounded-2xl border border-linea bg-papelAlto/55'
        : variante === 'destacada'
          ? 'papel-alto papel-alto--destacado'
          : 'papel-alto'

  const relleno = variante === 'regla' ? '' : 'p-5 sm:p-6'

  return (
    <section id={id} className={`${superficie} ${relleno} ${className} scroll-mt-24`}>
      {kicker || titulo || accion ? (
        <header
          className={`mb-4 flex items-start justify-between gap-4 ${
            variante === 'regla' ? 'pb-3' : 'border-b border-linea/80 pb-3'
          }`}
        >
          <div className="min-w-0">
            {kicker ? <p className="eyebrow mb-1.5">{kicker}</p> : null}
            {titulo ? (
              <h2 className="t-seccion flex items-center gap-2.5">
                {icono ? (
                  <span className="text-terracota" aria-hidden="true">
                    <Icono nombre={icono} tamano={20} />
                  </span>
                ) : null}
                {titulo}
              </h2>
            ) : null}
          </div>
          {accion ? <div className="shrink-0">{accion}</div> : null}
        </header>
      ) : null}
      {children}
    </section>
  )
}

/** Etiqueta de estado: micro texto en versalitas con un punto de color. */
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
    neutral: 'bg-papelHondo text-tintaSuave border-lineaFuerte',
    exito: 'bg-tealClaro text-teal border-[#C9DED1]',
    alerta: 'bg-[#F7EDD8] text-ambar border-doradoClaro',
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
      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-2.5 py-[3px] text-[13px] font-bold uppercase tracking-[0.06em] ${estilos[tono]}`}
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
    <div className="rounded-2xl border border-dashed border-lineaFuerte bg-papelAlto/40 px-5 py-9 text-center">
      <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-linea bg-papelHondo text-terracota">
        <Icono nombre={icono} tamano={24} />
      </span>
      <p className="t-seccion">{titulo}</p>
      {children ? (
        <div className="mx-auto mt-1.5 max-w-[38ch] text-[16px] leading-relaxed text-tintaSuave">
          {children}
        </div>
      ) : null}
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
      <div className="rounded-2xl border border-[#E7C4C0] bg-[#F9EAE8] p-5" role="alert">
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

/** Sello con las iniciales: el retrato que hay cuando no hay retrato. */
export function Sello({
  nombre,
  tamano = 64,
  className = ''
}: {
  nombre: string
  tamano?: number
  className?: string
}) {
  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <span
      className={`sello shrink-0 ${className}`}
      style={{ width: tamano, height: tamano, fontSize: Math.round(tamano * 0.36) }}
      aria-hidden="true"
    >
      {iniciales}
    </span>
  )
}
