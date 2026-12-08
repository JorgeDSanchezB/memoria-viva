export function formatearFecha(iso: string | null | undefined): string {
  if (!iso) return 'Sin fecha'
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return 'Sin fecha'
  return fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatearValor(valor: unknown): string {
  if (valor === null) return 'Sin dato'
  if (valor === undefined) return ''
  if (Array.isArray(valor)) return valor.map((v) => String(v)).join(' · ')
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  return String(valor)
}
