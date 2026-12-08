import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { crearAppDePrueba, drenarCola, cerrarApp, envDePrueba } from './helpers.js'

function ficherosTs(dir: string): string[] {
  const resultado: string[] = []
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) resultado.push(...ficherosTs(ruta))
    else if (ruta.endsWith('.ts')) resultado.push(ruta)
  }
  return resultado
}

describe('conmutación de proveedor de IA por configuración', () => {
  it('inyecta el segundo adaptador sin tocar el núcleo', async () => {
    const base = envDePrueba()
    const segunda = await crearAppDePrueba({
      env: {
        ...base,
        IA_MODE: 'real',
        IA_PROVIDER: 'segundo',
        SEGUNDO_PROVEEDOR_API_KEY: 'clave-falsa-de-prueba'
      },
      recuerdos: 0
    })
    try {
      expect(segunda.contenedor.entrevistador.proveedor).toBe('segundo')
      const sesion = await segunda.app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: { authorization: `Bearer ${segunda.env.DEVICE_DEMO_TOKEN}` }
      })
      await segunda.app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesion.json().sesion.id}/turnos`,
        headers: { authorization: `Bearer ${segunda.env.DEVICE_DEMO_TOKEN}` },
        payload: { texto: 'Recuerdo del segundo proveedor' }
      })
      await drenarCola(segunda.contenedor)
      const turnos = await segunda.app.inject({
        method: 'GET',
        url: `/api/v1/ella/sesiones/${sesion.json().sesion.id}/turnos?limit=10`,
        headers: { authorization: `Bearer ${segunda.env.DEVICE_DEMO_TOKEN}` }
      })
      const pregunta = turnos.json().items.find((t: { rol: string }) => t.rol === 'ia')
      expect(pregunta.texto).toMatch(/^Segundo proveedor:/)
    } finally {
      await cerrarApp(segunda.app, segunda.contenedor)
    }
  })

  it('ningún servicio ni controlador importa un adaptador de IA concreto', () => {
    const raiz = join(process.cwd(), 'src')
    const candidatos = [
      ...ficherosTs(join(raiz, 'services')),
      ...ficherosTs(join(raiz, 'http'))
    ]
    const infracciones: string[] = []
    for (const fichero of candidatos) {
      const contenido = readFileSync(fichero, 'utf8')
      if (/adapters\/ia\/(deepseek|fake)/.test(contenido)) {
        infracciones.push(fichero)
      }
    }
    expect(infracciones).toEqual([])
  })
})
