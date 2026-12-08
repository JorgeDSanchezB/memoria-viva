import { describe, it, expect } from 'vitest'
import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { crearAppDePrueba, cerrarApp } from './helpers.js'
import type { Recuerdo } from '../src/domain/types.js'

function ficherosTs(dir: string): string[] {
  const resultado: string[] = []
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) resultado.push(...ficherosTs(ruta))
    else if (ruta.endsWith('.ts')) resultado.push(ruta)
  }
  return resultado
}

describe('lista infinita: 5.000 recuerdos', () => {
  it('pagina con cursor opaco, estable y sin duplicados', async () => {
    const prueba = await crearAppDePrueba({ recuerdos: 0 })
    const { contenedor, config } = prueba
    try {
      const personaId = (await contenedor.repos.personas.listar({ limit: 1 })).items[0].id
      const total = 5000
      for (let i = 0; i < total; i += 1) {
        const recuerdo: Recuerdo = {
          id: randomUUID(),
          personaId,
          sesionId: null,
          turnoId: null,
          capituloId: null,
          tipo: 'anecdota',
          titulo: `Recuerdo de prueba ${i}`,
          atributos: {
            titulo: `Recuerdo de prueba ${i}`,
            descripcion: `Descripción del recuerdo número ${i}`,
            etapa: 'infancia'
          },
          erroresValidacion: [],
          esquemaVersion: config.esquema.version,
          estado: 'listo',
          sensibilidad: 'normal',
          validadoPor: null,
          validadoEn: null,
          createdAt: new Date(Date.now() - i),
          updatedAt: new Date(Date.now() - i)
        }
        await contenedor.repos.recuerdos.crear(recuerdo)
      }

      const inicio = performance.now()
      const primera = await contenedor.repos.recuerdos.listar({
        personaId,
        limit: 100
      })
      const fin = performance.now()
      expect(fin - inicio).toBeLessThan(500)
      expect(primera.items).toHaveLength(100)
      expect(primera.siguienteCursor).toMatch(/^[A-Za-z0-9_-]+$/)
      expect(primera.siguienteCursor).not.toContain('|')

      const repuesta = await contenedor.repos.recuerdos.listar({
        personaId,
        limit: 100
      })
      expect(repuesta.siguienteCursor).toBe(primera.siguienteCursor)

      const vistos = new Set<string>()
      let cursor: string | null | undefined = undefined
      let paginas = 0
      do {
        const pagina = await contenedor.repos.recuerdos.listar({
          personaId,
          limit: 100,
          cursor
        })
        for (const item of pagina.items) {
          expect(vistos.has(item.id)).toBe(false)
          vistos.add(item.id)
        }
        cursor = pagina.siguienteCursor
        paginas += 1
      } while (cursor && paginas < 100)

      expect(vistos.size).toBe(total)
      expect(paginas).toBe(50)
    } finally {
      await cerrarApp(prueba.app, contenedor)
    }
  }, 60000)

  it('ninguna consulta usa SELECT * y todos los findMany seleccionan columnas', () => {
    const raiz = join(process.cwd(), 'src')
    const ficheros = ficherosTs(raiz)
    const errores: string[] = []
    for (const fichero of ficheros) {
      const contenido = readFileSync(fichero, 'utf8')
      if (/SELECT\s+\*/i.test(contenido)) {
        errores.push(`${fichero}: contiene SELECT *`)
      }
      const coincidencias = contenido.matchAll(/\.findMany\(/g)
      for (const coincidencia of coincidencias) {
        const bloque = contenido.slice(coincidencia.index ?? 0, (coincidencia.index ?? 0) + 600)
        if (!/select\s*:/.test(bloque)) {
          errores.push(`${fichero}: findMany sin select`)
        }
      }
    }
    expect(errores).toEqual([])
  })
})
