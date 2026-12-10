/**
 * Un solo sitio para dar formato a fechas y números. Antes cada pantalla
 * formateaba a su manera y una misma fecha aparecía de tres formas distintas.
 */

const FECHA_LARGA: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'long',
  year: 'numeric'
}

export function formatearFecha(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha'
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return 'Sin fecha'
  return fecha.toLocaleDateString('es-ES', FECHA_LARGA)
}

/** Fecha sin hora y sin depender de la zona: lo que se guarda es un día. */
export function formatearDia(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha'
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return 'Sin fecha'
  return fecha.toLocaleDateString('es-ES', { ...FECHA_LARGA, timeZone: 'UTC' })
}

export function formatearFechaCorta(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha'
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return 'Sin fecha'
  return fecha.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function formatearFechaHora(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha'
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return 'Sin fecha'
  return fecha.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

/** «5000» → «5.000»: separador de millar español. */
export function formatearNumero(valor: number): string {
  return new Intl.NumberFormat('es-ES').format(valor)
}

export function formatearValor(valor: unknown): string {
  if (valor === null) return 'Sin dato'
  if (valor === undefined) return ''
  if (Array.isArray(valor)) return valor.map((v) => String(v)).join(' · ')
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  return String(valor)
}