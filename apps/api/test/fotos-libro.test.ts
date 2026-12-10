import { describe, it, expect } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  crearAppDePrueba,
  cerrarApp,
  loginAdmin,
  personaIdDePrueba,
  envDePrueba
} from './helpers.js'
import type { RedactorLibro } from '../src/ports/redactor-libro.js'
import { parsearCapitulo } from '../src/adapters/ia/redactor-libro.js'

// PNG 1x1 válido.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

function cuerpoMultipart(
  boundary: string,
  archivo: { nombre: string; mime: string; bytes: Buffer; campo?: string }
): Buffer {
  const campo = archivo.campo ?? 'foto'
  const partes = [
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${campo}"; filename="${archivo.nombre}"\r\nContent-Type: ${archivo.mime}\r\n\r\n`
    ),
    archivo.bytes,
    Buffer.from('\r\n'),
    Buffer.from(`--${boundary}--\r\n`)
  ]
  return Buffer.concat(partes)
}

class RedactorFijo implements RedactorLibro {
  readonly proveedor = 'prueba'
  peticiones: string[] = []

  async redactar(peticion: { persona: string; etapa: string }) {
    this.peticiones.push(peticion.etapa)
    return {
      introduccion: `Así recuerdo yo la ${peticion.etapa.toLowerCase()}.`,
      parrafos: [
        'Mi padre tenía las manos ásperas de trabajar el campo.',
        'Los domingos olía a guiso y a pan recién hecho.'
      ]
    }
  }
}

describe('fotos de los recuerdos', () => {
  it('sube una foto, la sirve con autorización y la incrusta en el libro', async () => {
    const prueba = await crearAppDePrueba({ recuerdos: 0 })
    const { app, contenedor, env } = prueba
    try {
      const token = await loginAdmin(app, env)
      const personaId = await personaIdDePrueba(contenedor)
      const boundary = '----memoria-viva-foto'

      const subida = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/fotos`,
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': `multipart/form-data; boundary=${boundary}`
        },
        payload: cuerpoMultipart(boundary, {
          nombre: 'abuela.png',
          mime: 'image/png',
          bytes: PNG
        })
      })
      expect(subida.statusCode).toBe(201)
      const foto = subida.json().foto as { ref: string; url: string }
      expect(foto.ref.startsWith(`${personaId}/`)).toBe(true)

      const lectura = await app.inject({
        method: 'GET',
        url: foto.url,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(lectura.statusCode).toBe(200)
      expect(lectura.headers['content-type']).toContain('image/png')
      expect(Buffer.compare(lectura.rawPayload, PNG)).toBe(0)

      // En el navegador una <img> no puede mandar cabeceras: la sesión va en la
      // cookie HttpOnly y el servidor la acepta igual que el Bearer.
      const porCookie = await app.inject({
        method: 'GET',
        url: foto.url,
        headers: { cookie: `${contenedor.config.limites.seguridad.sesion.cookie}=${token}` }
      })
      expect(porCookie.statusCode).toBe(200)
      expect(Buffer.compare(porCookie.rawPayload, PNG)).toBe(0)

      const sinToken = await app.inject({ method: 'GET', url: foto.url })
      expect(sinToken.statusCode).toBe(401)

      const recuerdo = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/recuerdos`,
        headers: { authorization: `Bearer ${token}` },
        payload: {
          tipo: 'anecdota',
          atributos: {
            titulo: 'El patio de la abuela',
            descripcion: 'En el patio había un limonero y una parra.',
            etapa: 'infancia',
            foto: foto.ref
          }
        }
      })
      expect(recuerdo.statusCode).toBe(201)

      const generado = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/libro/generar`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(generado.statusCode).toBe(202)

      const exportado = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/libro/exportacion?formato=html`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(exportado.statusCode).toBe(200)
      expect(exportado.body).toContain('data:image/png;base64,')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('rechaza formatos que no son imagen', async () => {
    const prueba = await crearAppDePrueba({ recuerdos: 0 })
    const { app, contenedor, env } = prueba
    try {
      const token = await loginAdmin(app, env)
      const personaId = await personaIdDePrueba(contenedor)
      const boundary = '----memoria-viva-foto-mala'
      const respuesta = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/fotos`,
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': `multipart/form-data; boundary=${boundary}`
        },
        payload: cuerpoMultipart(boundary, {
          nombre: 'notas.txt',
          mime: 'text/plain',
          bytes: Buffer.from('no soy una foto')
        })
      })
      expect(respuesta.statusCode).toBe(422)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})

describe('libro narrado', () => {
  it('guarda el capítulo redactado y lo usa en la exportación', async () => {
    const redactor = new RedactorFijo()
    const prueba = await crearAppDePrueba({
      recuerdos: 0,
      redactor,
      env: envDePrueba({ FOTOS_LOCAL_DIR: mkdtempSync(join(tmpdir(), 'mv-fotos-')) })
    })
    const { app, contenedor, env } = prueba
    try {
      const token = await loginAdmin(app, env)
      const personaId = await personaIdDePrueba(contenedor)
      await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/recuerdos`,
        headers: { authorization: `Bearer ${token}` },
        payload: {
          tipo: 'anecdota',
          atributos: {
            titulo: 'La boda de mis padres',
            descripcion: 'Se casaron en septiembre, con una merienda sencilla.',
            etapa: 'infancia'
          }
        }
      })

      const generado = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/libro/generar`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(generado.statusCode).toBe(202)
      expect(redactor.peticiones.length).toBeGreaterThan(0)

      const libro = await contenedor.repos.capitulos.listarPorPersona(personaId, { limit: 30 })
      const capitulo = libro.items[0]
      expect(capitulo.texto).toContain('Así recuerdo yo la infancia')
      expect(capitulo.texto).toContain('manos ásperas')

      const exportado = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/libro/exportacion?formato=html`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(exportado.statusCode).toBe(200)
      expect(exportado.body).toContain('Los domingos olía a guiso')
      expect(exportado.body).toContain('La boda de mis padres')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('si el redactor falla, el libro se genera con los recuerdos tal cual', async () => {
    const roto: RedactorLibro = {
      proveedor: 'roto',
      async redactar() {
        throw new Error('el proveedor está caído')
      }
    }
    const prueba = await crearAppDePrueba({ recuerdos: 0, redactor: roto })
    const { app, contenedor, env } = prueba
    try {
      const token = await loginAdmin(app, env)
      const personaId = await personaIdDePrueba(contenedor)
      await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/recuerdos`,
        headers: { authorization: `Bearer ${token}` },
        payload: {
          tipo: 'anecdota',
          atributos: {
            titulo: 'El primer viaje',
            descripcion: 'Fuimos a la costa en tren, con bocadillos de tortilla.',
            etapa: 'juventud'
          }
        }
      })

      const generado = await app.inject({
        method: 'POST',
        url: `/api/v1/admin/personas/${personaId}/libro/generar`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(generado.statusCode).toBe(202)

      const capitulos = await contenedor.repos.capitulos.listarPorPersona(personaId, { limit: 30 })
      expect(capitulos.items[0].texto).toBeNull()

      const exportado = await app.inject({
        method: 'GET',
        url: `/api/v1/admin/personas/${personaId}/libro/exportacion?formato=html`,
        headers: { authorization: `Bearer ${token}` }
      })
      expect(exportado.statusCode).toBe(200)
      expect(exportado.body).toContain('bocadillos de tortilla')
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})

describe('respuesta del redactor', () => {
  it('acepta JSON con vallas de markdown y texto alrededor', () => {
    const capitulo = parsearCapitulo(
      'Aquí tienes:/n```json\n{"introduccion":"Una infancia de patio.","parrafos":["Primer recuerdo.","Segundo recuerdo."]}\n```'
    )
    expect(capitulo.introduccion).toBe('Una infancia de patio.')
    expect(capitulo.parrafos).toHaveLength(2)
  })

  it('rechaza una respuesta sin párrafos', () => {
    expect(() => parsearCapitulo('{"introduccion":"Solo intro","parrafos":[]}')).toThrow(
      /capítulo inválido/
    )
  })

  it('rechaza texto que no es JSON', () => {
    expect(() => parsearCapitulo('Lo siento, no puedo ayudar con eso.')).toThrow(/JSON/)
  })
})
