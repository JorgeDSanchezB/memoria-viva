import type { FiltroPaginacion, Pagina } from './types.js'

export interface CursorDecodificado {
  createdAt: string
  id: string
}

/**
 * Cursor opaco para el cliente: base64url de `createdAt|id`. El contrato no
 * documenta el contenido y el servidor nunca acepta offsets.
 */
export function codificarCursor(valor: CursorDecodificado): string {
  return Buffer.from(`${valor.createdAt}|${valor.id}`, 'utf8').toString('base64url')
}

export function decodificarCursor(cursor: string): CursorDecodificado {
  let crudo: string
  try {
    crudo = Buffer.from(cursor, 'base64url').toString('utf8')
  } catch {
    throw new Error('Cursor inválido.')
  }
  const partes = crudo.split('|')
  if (partes.length !== 2 || !partes[0] || !partes[1]) {
    throw new Error('Cursor inválido.')
  }
  return { createdAt: partes[0], id: partes[1] }
}

/**
 * Paginación en memoria compartida por los repositorios de prueba. Ordena por
 * createdAt DESC, id DESC y aplica el cursor con comparación lexicográfica.
 * Complejidad: O(n log n) por la ordenación; el repositorio SQL usa índice.
 */
export function paginarEnMemoria<T extends { id: string; createdAt: Date }>(
  items: T[],
  filtro: FiltroPaginacion
): Pagina<T> {
  const ordenados = [...items].sort((a, b) => {
    const porFecha = b.createdAt.getTime() - a.createdAt.getTime()
    if (porFecha !== 0) return porFecha
    return b.id.localeCompare(a.id)
  })
  let inicio = 0
  if (filtro.cursor) {
    const cursor = decodificarCursor(filtro.cursor)
    const fecha = new Date(cursor.createdAt).getTime()
    inicio = ordenados.findIndex((item) => {
      const t = item.createdAt.getTime()
      if (t !== fecha) return false
      return item.id === cursor.id
    })
    if (inicio === -1) {
      // El cursor ya no existe (elemento borrado): se continúa desde la posición
      // que le correspondería para no devolver duplicados ni saltos.
      inicio = ordenados.findIndex((item) => {
        const t = item.createdAt.getTime()
        if (t > fecha) return false
        if (t < fecha) return true
        return item.id < cursor.id
      })
      if (inicio === -1) inicio = ordenados.length
    } else {
      inicio += 1
    }
  }
  const pagina = ordenados.slice(inicio, inicio + filtro.limit)
  const hayMas = inicio + filtro.limit < ordenados.length
  const ultimo = pagina[pagina.length - 1]
  return {
    items: pagina,
    siguienteCursor:
      hayMas && ultimo
        ? codificarCursor({
            createdAt: ultimo.createdAt.toISOString(),
            id: ultimo.id
          })
        : null,
    tieneMas: hayMas
  }
}
