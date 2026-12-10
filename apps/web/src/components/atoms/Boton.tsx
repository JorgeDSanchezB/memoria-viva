import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Icono, type NombreIcono } from './Icono'

interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: 'primario' | 'secundario' | 'fantasma' | 'peligro'
  grande?: boolean
  icono?: NombreIcono
  iconoDerecha?: NombreIcono
  children: ReactNode
}

const ESTILOS: Record<NonNullable<BotonProps['variante']>, string> = {
  primario: 'boton--primario',
  secundario: 'boton--secundario',
  fantasma: 'boton--fantasma',
  peligro: 'boton--peligro'
}

/**
 * Botón único del sistema. Todo el mundo usa el mismo componente para que los
 * estados (foco, pulsado, deshabilitado) sean idénticos en todas las pantallas.
 * En /ella el tamaño grande garantiza los 64 px de la regla de accesibilidad.
 */
export function Boton({
  variante = 'secundario',
  grande = false,
  icono,
  iconoDerecha,
  className = '',
  children,
  ...resto
}: BotonProps) {
  const tamano = grande
    ? 'min-h-[64px] px-7 py-3 text-[24px] leading-tight'
    : 'min-h-[48px] px-4 py-2 text-[17px]'
  return (
    <button className={`boton ${ESTILOS[variante]} ${tamano} ${className}`} {...resto}>
      {icono ? <Icono nombre={icono} tamano={grande ? 26 : 20} /> : null}
      <span>{children}</span>
      {iconoDerecha ? <Icono nombre={iconoDerecha} tamano={grande ? 26 : 20} /> : null}
    </button>
  )
}