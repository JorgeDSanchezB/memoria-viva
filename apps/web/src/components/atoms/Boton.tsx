import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'primario' | 'secundario' | 'peligro'
  grande?: boolean
  children: ReactNode
}

export function Boton({
  variante = 'secundario',
  grande = false,
  className = '',
  children,
  ...resto
}: BotonProps) {
  const base =
    'inline-flex items-center justify-center rounded-2xl font-semibold transition-colors focus-visible:outline focus-visible:outline-4 focus-visible:outline-amber-500 disabled:opacity-50'
  const tamano = grande
    ? 'min-h-[64px] px-6 py-3 text-[24px] leading-tight'
    : 'min-h-[48px] px-4 py-2 text-[18px]'
  const estilos: Record<string, string> = {
    primario: 'bg-teal text-white hover:bg-[#0b3f27]',
    secundario: 'bg-transparent text-tinta border-2 border-tinta hover:bg-tealClaro',
    peligro: 'bg-error text-white hover:bg-[#6f1717]'
  }
  return (
    <button
      className={`${base} ${tamano} ${estilos[variante]} ${className}`}
      {...resto}
    >
      {children}
    </button>
  )
}
