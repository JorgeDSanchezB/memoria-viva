import { describe, it, expect } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  CONFIG_DIR,
  crearAppDePrueba,
  drenarCola,
  loginAdmin,
  cerrarApp,
  envDePrueba
} from './helpers.js'
import { cargarConfiguracion } from '../src/config/index.js'
import type { FastifyInstance } from 'fastify'

function cuerpoMultipart(
  boundary: string,
  campos: Record<string, string>,
  archivo: { nombre: string; mime: string; bytes: Buffer } | null
): Buffer {
  const partes: Buffer[] = []
  for (const [clave, valor] of Object.entries(campos)) {
    partes.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${clave}"\r\n\r\n${valor}\r\n`
      )
    )
  }
  if (archivo) {
    partes.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="${archivo.nombre}"\r\nContent-Type: ${archivo.mime}\r\n\r\n`
      )
    )
    partes.push(archivo.bytes)
    partes.push(Buffer.from('\r\n'))
  }
  partes.push(Buffer.from(`--${boundary}--\r\n`))
  return Buffer.concat(partes)
}

async function sesionActiva(app: FastifyInstance, token: string): Promise<string> {
  const respuesta = await app.inject({
    method: 'GET',
    url: '/api/v1/ella/sesion',
    headers: { authorization: `Bearer ${token}` }
  })
  return respuesta.json().sesion.id as string
}

async function audioUrlDeExportacion(app: FastifyInstance, jwt: string): Promise<string> {
  const personas = await app.inject({
    method: 'GET',
    url: '/api/v1/admin/personas',
    headers: { authorization: `Bearer ${jwt}` }
  })
  const exportacion = await app.inject({
    method: 'GET',
    url: `/api/v1/admin/personas/${personas.json().items[0].id}/exportacion`,
    headers: { authorization: `Bearer ${jwt}` }
  })
  const turnos = exportacion
    .json()
    .sesiones.flatMap((s: { turnos: Array<Record<string, unknown>> }) => s.turnos)
  const turno = turnos.find((t) => t.audioUrl !== null)
  if (!turno) throw new Error('No hay audio en la exportación.')
  return String(turno.audioUrl)
}

describe('audio por multipart: el tamaño real manda', () => {
  it('acepta 300 KB, muy por encima del límite del cuerpo JSON', async () => {
    const prueba = await crearAppDePrueba({ recuerdos: 0 })
    const { app, contenedor, env } = prueba
    try {
      const sesionId = await sesionActiva(app, env.DEVICE_DEMO_TOKEN)
      const boundary = '----memoria-viva-prueba'
      // 300 KB > 262144 B (seguridad.maxTamanoBodyJson): por JSON fallaría con 413.
      const bytes = Buffer.alloc(300 * 1024, 7)
      const cuerpo = cuerpoMultipart(
        boundary,
        { texto: 'Audio largo de prueba', duracionMs: '45000' },
        { nombre: 'turno.webm', mime: 'audio/webm', bytes }
      )
      const turno = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: {
          authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}`,
          'content-type': `multipart/form-data; boundary=${boundary}`
        },
        payload: cuerpo
      })
      expect(turno.statusCode).toBe(202)
      await drenarCola(contenedor)

      const jwt = await loginAdmin(app, env)
      const url = await audioUrlDeExportacion(app, jwt)
      const descarga = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      })
      expect(descarga.statusCode).toBe(200)
      expect(descarga.rawPayload.length).toBe(bytes.length)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('rechaza un archivo mayor que audio.maxBytes con 413', async () => {
    const prueba = await crearAppDePrueba({ recuerdos: 0 })
    const { app, contenedor, env } = prueba
    try {
      const sesionId = await sesionActiva(app, env.DEVICE_DEMO_TOKEN)
      const boundary = '----memoria-viva-grande'
      const bytes = Buffer.alloc(5 * 1024 * 1024 + 1024, 1)
      const cuerpo = cuerpoMultipart(
        boundary,
        { duracionMs: '300000' },
        { nombre: 'turno.webm', mime: 'audio/webm', bytes }
      )
      const respuesta = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: {
          authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}`,
          'content-type': `multipart/form-data; boundary=${boundary}`
        },
        payload: cuerpo
      })
      expect(respuesta.statusCode).toBe(413)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('rechaza un formato de audio no permitido', async () => {
    const prueba = await crearAppDePrueba({ recuerdos: 0 })
    const { app, contenedor, env } = prueba
    try {
      const sesionId = await sesionActiva(app, env.DEVICE_DEMO_TOKEN)
      const boundary = '----memoria-viva-mime'
      const cuerpo = cuerpoMultipart(
        boundary,
        { texto: 'x' },
        { nombre: 'turno.exe', mime: 'application/x-msdownload', bytes: Buffer.from('no-audio') }
      )
      const respuesta = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: {
          authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}`,
          'content-type': `multipart/form-data; boundary=${boundary}`
        },
        payload: cuerpo
      })
      expect(respuesta.statusCode).toBe(422)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})

describe('límites de sesión aplicados en el servidor', () => {
  it('al superar la duración máxima cierra la sesión y sigue en una nueva', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'mv-sesion-'))
    cpSync(CONFIG_DIR, dir, { recursive: true })
    const ruta = join(dir, 'limits.yaml')
    writeFileSync(
      ruta,
      readFileSync(ruta, 'utf8').replace('maxDuracionMs: 3600000', 'maxDuracionMs: 1')
    )
    const config = cargarConfiguracion(dir)
    const prueba = await crearAppDePrueba({
      config,
      env: envDePrueba({ CONFIG_DIR: dir }),
      recuerdos: 0
    })
    const { app, contenedor, env } = prueba
    try {
      const sesionId = await sesionActiva(app, env.DEVICE_DEMO_TOKEN)
      await new Promise((r) => setTimeout(r, 15))
      const respuesta = await app.inject({
        method: 'POST',
        url: `/api/v1/ella/sesiones/${sesionId}/turnos`,
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` },
        payload: { texto: 'Una respuesta cualquiera' }
      })
      // Caducar no bloquea a la persona: el turno entra en una sesión nueva.
      expect(respuesta.statusCode).toBe(202)
      expect(respuesta.json().sesion.id).not.toBe(sesionId)
      expect(respuesta.json().turno.sesionId).toBe(respuesta.json().sesion.id)

      const despues = await app.inject({
        method: 'GET',
        url: '/api/v1/ella/sesion',
        headers: { authorization: `Bearer ${env.DEVICE_DEMO_TOKEN}` }
      })
      expect(despues.json().sesion.id).toBe(respuesta.json().sesion.id)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
