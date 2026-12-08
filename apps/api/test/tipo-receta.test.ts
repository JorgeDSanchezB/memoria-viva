import { describe, it, expect } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse, stringify } from 'yaml'
import { cargarConfiguracion } from '../src/config/index.js'
import { crearAppDePrueba, envDePrueba, loginAdmin, cerrarApp, CONFIG_DIR } from './helpers.js'

describe('extensibilidad: tipo de recuerdo nuevo (receta)', () => {
  it('añade receta solo con configuración y renderiza, pagina y exporta', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mv-tipo-'))
    cpSync(CONFIG_DIR, dir, { recursive: true })
    const rutaTipos = join(dir, 'tipos-recuerdo.yaml')
    const tipos = parse(readFileSync(rutaTipos, 'utf8')) as {
      version: number
      tipos: Array<Record<string, unknown>>
    }
    tipos.tipos.push({
      id: 'receta',
      etiqueta: 'Receta de casa',
      descripcion: 'Una receta y la historia que hay detrás.',
      camposObligatorios: ['titulo', 'descripcion', 'ingredientes', 'pasos'],
      camposOpcionales: ['fecha', 'etiquetas', 'personasMencionadas'],
      plantillaCapitulo: { titulo: '{{titulo}}', cuerpo: '{{descripcion}}' }
    })
    writeFileSync(rutaTipos, stringify(tipos))

    const env = envDePrueba({ CONFIG_DIR: dir })
    const config = cargarConfiguracion(dir)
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

      const recetaValida = {
        tipo: 'receta',
        atributos: {
          titulo: 'Arroz con pollo de la abuela',
          descripcion: 'Se hacía los domingos para toda la familia.',
          etapa: 'adultez',
          ingredientes: ['Arroz', 'Pollo', 'Azafrán'],
          pasos: ['Sofríe el pollo', 'Añade el arroz', 'Deja reposar']
        }
      }
      for (let i = 0; i < 3; i += 1) {
        const respuesta = await app.inject({
          method: 'POST',
          url: `/api/v1/admin/personas/${personaId}/recuerdos`,
          headers: { authorization: `Bearer ${jwt}` },
          payload: {
            ...recetaValida,
            atributos: { ...recetaValida.atributos, titulo: `${recetaValida.atributos.titulo} ${i + 1}` }
          }
        })
        expect(respuesta.statusCode).toBe(201)
        expect(respuesta.json().validacion.ok).toBe(true)
      }

      const invalida = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/recuerdos`,
        headers: { authorization: `Bearer ${jwt}` },
        payload: {
          tipo: 'receta',
          atributos: {
            titulo: 'Receta incompleta',
            descripcion: 'Faltan pasos e ingredientes.',
            etapa: 'adultez'
          }
        }
      })
      expect(invalida.json().recuerdo.estado).toBe('requiere_revision')
      expect(invalida.json().validacion.ok).toBe(false)

      const primera = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/recuerdos?limit=2`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      expect(primera.json().items).toHaveLength(2)
      expect(primera.json().tieneMas).toBe(true)
      const segunda = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/recuerdos?limit=2&cursor=${primera.json().siguienteCursor}`,
        headers: { authorization: `Bearer ${jwt}` }
      })
      expect(segunda.statusCode).toBe(200)
      expect(segunda.json().items.length).toBeGreaterThan(0)

      await contenedor.libro.generar(personaId)
      const exportado = await contenedor.libro.exportar(personaId, 'html')
      const html = exportado.buffer.toString('utf8')
      expect(html).toContain('Ingredientes')
      expect(html).toContain('Arroz')
      expect(html).not.toContain('Receta incompleta')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
