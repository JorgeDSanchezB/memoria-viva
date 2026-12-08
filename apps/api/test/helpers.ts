import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cargarEnv, type Env } from '../src/config/env.js'
import { cargarConfiguracion, type Configuracion } from '../src/config/index.js'
import { crearContenedor, type Contenedor, type OpcionesContenedor } from '../src/container.js'
import { construirApp } from '../src/http/app.js'
import { sembrarDemo } from '../src/seed-demo.js'
import { ColaMemoria } from '../src/adapters/cola/memoria.js'
import type { FastifyInstance } from 'fastify'

export const CONFIG_DIR = fileURLToPath(new URL('../../../config', import.meta.url))

export function envDePrueba(extra: Record<string, string> = {}): Env {
  return cargarEnv({
    NODE_ENV: 'test',
    PORT: '3999',
    LOG_LEVEL: 'silent',
    CONFIG_DIR,
    IA_MODE: 'demo',
    IA_PROVIDER: 'fake',
    REPO_MODE: 'memoria',
    QUEUE_MODE: 'memoria',
    AUDIO_STORAGE: 'local',
    AUDIO_LOCAL_DIR: mkdtempSync(join(tmpdir(), 'mv-audio-')),
    STT_MODE: 'demo',
    TTS_MODE: 'webspeech',
    JWT_SECRET: 'secreto-de-pruebas-1234567890',
    JWT_TTL_HOURS: '1',
    ADMIN_DEMO_EMAIL: 'familia@memoriaviva.local',
    ADMIN_DEMO_PASSWORD: 'familiar-demo-2026',
    DEVICE_DEMO_TOKEN: 'demo-dispositivo-madre-2026',
    DEMO_SEED_RECUERDOS: '0',
    ...extra
  })
}

export interface OpcionesAppPrueba extends OpcionesContenedor {
  recuerdos?: number
  sembrar?: boolean
  nombrePersona?: string
}

export async function crearAppDePrueba(
  opciones: OpcionesAppPrueba = {}
): Promise<{
  app: FastifyInstance
  contenedor: Contenedor
  config: Configuracion
  env: Env
}> {
  const env = opciones.env ?? envDePrueba()
  const config =
    opciones.config ?? cargarConfiguracion(CONFIG_DIR, env.ESQUEMA_RECUERDOS_PATH)
  const contenedor = crearContenedor({ env, config, ...opciones })
  const app = await construirApp(contenedor)
  if (opciones.sembrar !== false) {
    await sembrarDemo(contenedor.repos, config, {
      email: env.ADMIN_DEMO_EMAIL,
      password: env.ADMIN_DEMO_PASSWORD,
      token: env.DEVICE_DEMO_TOKEN,
      recuerdos: opciones.recuerdos ?? 0,
      nombre: opciones.nombrePersona
    })
  }
  return { app, contenedor, config, env }
}

export async function loginAdmin(app: FastifyInstance, env: Env): Promise<string> {
  const respuesta = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    payload: { email: env.ADMIN_DEMO_EMAIL, password: env.ADMIN_DEMO_PASSWORD }
  })
  if (respuesta.statusCode !== 200) {
    throw new Error(`Login falló: ${respuesta.statusCode} ${respuesta.body}`)
  }
  return respuesta.json().token as string
}

export async function personaIdDePrueba(contenedor: Contenedor): Promise<string> {
  const personas = await contenedor.repos.personas.listar({ limit: 1 })
  if (!personas.items[0]) throw new Error('No hay persona sembrada.')
  return personas.items[0].id
}

export async function drenarCola(contenedor: Contenedor): Promise<void> {
  if (contenedor.cola instanceof ColaMemoria) {
    await contenedor.cola.drenar()
  }
}

export async function cerrarApp(
  app: FastifyInstance,
  contenedor: Contenedor
): Promise<void> {
  await app.close()
  await contenedor.cerrar()
}


export function configConBackoffCorto(): {
  config: Configuracion
  dir: string
} {
  const dir = mkdtempSync(join(tmpdir(), 'mv-backoff-'))
  cpSync(CONFIG_DIR, dir, { recursive: true })
  const ruta = join(dir, 'limits.yaml')
  writeFileSync(
    ruta,
    readFileSync(ruta, 'utf8')
      .replace('maxReintentos: 5', 'maxReintentos: 3')
      .replace('backoffInicialMs: 1000', 'backoffInicialMs: 1')
      .replace('backoffMaxMs: 60000', 'backoffMaxMs: 2')
  )
  return { config: cargarConfiguracion(dir), dir }
}
