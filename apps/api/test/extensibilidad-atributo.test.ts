import { describe, it, expect } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { cargarConfiguracion } from '../src/config/index.js'
import { crearAppDePrueba, envDePrueba, loginAdmin, cerrarApp, CONFIG_DIR } from './helpers.js'

describe('extensibilidad: atributo nuevo solo con configuración', () => {
  it('añade lugar al esquema y lo ve en panel, API y exportación', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mv-esquema-'))
    cpSync(CONFIG_DIR, dir, { recursive: true })
    const rutaEsquema = join(dir, 'esquema-recuerdos.v1.json')
    const esquema = JSON.parse(readFileSync(rutaEsquema, 'utf8'))
    esquema.properties.lugar = {
      type: 'string',
      maxLength: 200,
      'x-label': 'Lugar',
      'x-order': 9
    }
    writeFileSync(rutaEsquema, JSON.stringify(esquema, null, 2))

    const env = envDePrueba({ ESQUEMA_RECUERDOS_PATH: rutaEsquema })
    const config = cargarConfiguracion(dir, rutaEsquema)
    const prueba = await crearAppDePrueba({ env, config, recuerdos: 0 })
    const { app, contenedor } = prueba
    try {
      const jwt = await loginAdmin(app, env)
      const personas = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/personas',
        headers: { authorization: `Bearer ${jwt}` }
      })
      const personaId = personas.json().items[0].id

      const creado = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/recuerdos`,
        headers: { authorization: `Bearer ${jwt}` },
        payload: {
          tipo: 'anecdota',
          atributos: {
            titulo: 'El patio de la calle de la Fuente',
            descripcion: 'El limonero daba sombra a la pileta de piedra.',
            etapa: 'infancia',
            lugar: 'Calle de la Fuente, número 3'
          }
        }
      })
      expect(creado.statusCode).toBe(201)
      expect(creado.json().validacion.ok).toBe(true)
      expect(creado.json().recuerdo.estado).toBe('listo')
      expect(creado.json().recuerdo.atributos.lugar).toBe('Calle de la Fuente, número 3')

      const listado = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/recuerdos?limit=10`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      expect(listado.json().items[0].atributos.lugar).toBe('Calle de la Fuente, número 3')

      const generado = await contenedor.libro.generar(personaId)
      expect(generado.capitulos).toBeGreaterThanOrEqual(1)
      const exportado = await contenedor.libro.exportar(personaId, 'html')
      const html = exportado.buffer.toString('utf8')
      expect(html).toContain('Lugar')
      expect(html).toContain('Calle de la Fuente, número 3')

      const pdf = await contenedor.libro.exportar(personaId, 'pdf')
      expect(pdf.buffer.subarray(0, 4).toString('utf8')).toBe('%PDF')
      expect(pdf.buffer.length).toBeGreaterThan(1000)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
