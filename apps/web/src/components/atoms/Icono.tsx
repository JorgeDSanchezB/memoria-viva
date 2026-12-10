import type { SVGProps } from 'react'

/**
 * Iconos dibujados a mano en SVG (trazo de 1.6, esquinas redondeadas). Sin
 * librería ni fuentes de iconos: pesan poco y heredan el color del texto.
 */
export type NombreIcono =
  | 'micro'
  | 'parar'
  | 'repetir'
  | 'teclado'
  | 'libro'
  | 'personas'
  | 'escudo'
  | 'descargar'
  | 'papelera'
  | 'flecha'
  | 'chispa'
  | 'sobre'
  | 'ojo'
  | 'nube'
  | 'altavoz'
  | 'chapa'
  | 'salir'

const TRAZOS: Record<NombreIcono, React.ReactNode> = {
  micro: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.5V21" />
      <path d="M8.5 21h7" />
    </>
  ),
  parar: <rect x="7" y="7" width="10" height="10" rx="2" />,
  repetir: (
    <>
      <path d="M4 12a8 8 0 1 0 2.6-5.9" />
      <path d="M4 4v4.5h4.5" />
    </>
  ),
  teclado: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
      <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M18 14h.01M9 14h6" />
    </>
  ),
  libro: (
    <>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" />
      <path d="M4 5.5v16" />
      <path d="M8 7.5h8M8 11h6" />
    </>
  ),
  personas: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M17.5 14.2A5 5 0 0 1 21 20" />
    </>
  ),
  escudo: (
    <>
      <path d="M12 3l7 2.8v5.4c0 4.2-2.9 7.6-7 9.8-4.1-2.2-7-5.6-7-9.8V5.8z" />
      <path d="M8.8 11.8l2.3 2.3 4.1-4.4" />
    </>
  ),
  descargar: (
    <>
      <path d="M12 3v11" />
      <path d="M7.5 10l4.5 4.5 4.5-4.5" />
      <path d="M4 19.5h16" />
    </>
  ),
  papelera: (
    <>
      <path d="M4 7h16" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="M6.5 7l1 13h9l1-13" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
  flecha: (
    <>
      <path d="M4 12h15" />
      <path d="M13.5 6.5L19 12l-5.5 5.5" />
    </>
  ),
  chispa: (
    <>
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M18.5 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
    </>
  ),
  sobre: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="2.5" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  ojo: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  nube: (
    <>
      <path d="M7 18.5a4 4 0 0 1-.4-8 5.5 5.5 0 0 1 10.5 1.2A3.6 3.6 0 0 1 16.8 18.5z" />
    </>
  ),
  altavoz: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
      <path d="M18 6.5a8 8 0 0 1 0 11" />
    </>
  ),
  chapa: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2.5" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4 17l4.5-4.5 3.5 3.5 3-3L20 17" />
    </>
  ),
  salir: (
    <>
      <path d="M13.5 4.5H7A1.8 1.8 0 0 0 5.2 6.3v11.4A1.8 1.8 0 0 0 7 19.5h6.5" />
      <path d="M10.5 12h9" />
      <path d="M16.5 8.8 19.7 12l-3.2 3.2" />
    </>
  )
}

export function Icono({
  nombre,
  tamano = 22,
  trazo = 1.6,
  ...resto
}: { nombre: NombreIcono; tamano?: number; trazo?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={trazo}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...resto}
    >
      {TRAZOS[nombre]}
    </svg>
  )
}