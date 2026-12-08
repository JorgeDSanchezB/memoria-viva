import type { Configuracion } from '../config/index.js'
import type { Pagina } from '../domain/types.js'
import type { PaginacionQuery } from './schemas/index.js'
import { decodificarCursor } from '../domain/paginacion.js'
import { ErrorValidacion } from '../domain/errors.js'

export function resolverPaginacion(
  query: PaginacionQuery,
  config: Configuracion
): { limit: number; cursor: string | null } {
  const limite = Math.min(
    query.limit ?? config.limites.paginacion.limitPorDefecto,
    config.limites.paginacion.limitMaximo
  )
  let cursor: string | null = null
  if (query.cursor) {
    try {
      decodificarCursor(query.cursor)
      cursor = query.cursor
    } catch {
      throw new ErrorValidacion('El cursor de paginación no es válido.')
    }
  }
  return { limit: limite, cursor }
}

export function respuestaPagina<T, U>(pagina: Pagina<T>, mapear: (item: T) => U) {
  return {
    items: pagina.items.map(mapear),
    siguienteCursor: pagina.siguienteCursor,
    tieneMas: pagina.tieneMas
  }
}

export function parametrosId(valor: unknown): string {
  return (valor as { id: string }).id
}
