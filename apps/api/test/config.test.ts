import { describe, it, expect } from 'vitest'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parse } from 'dotenv'
import { cargarEnv } from '../src/config/env.js'
import { cargarConfiguracion } from '../src/config/index.js'
import { CONFIG_DIR } from './helpers.js'

describe('configuración validada al arranque', () => {
  it('carga el banco de preguntas y el esquema reales', () => {
    const config = cargarConfiguracion(CONFIG_DIR)
    expect(config.preguntas.preguntas.length).toBeGreaterThanOrEqual(40)
    expect(config.preguntas.etapas).toHaveLength(5)
    expect(config.esquema.version).toBe('v1')
    expect(config.tipos.tipos.some((t) => t.id === 'anecdota')).toBe(true)
    expect(config.validador.validar({ titulo: 'Una mañana', descripcion: 'Texto', etapa: 'infancia' }).ok).toBe(true)
  })

  it('valida el fichero .env.example completo', () => {
    const contenido = readFileSync('../../.env.example', 'utf8')
    const variables = parse(contenido)
    expect(() => cargarEnv(variables)).not.toThrow()
    expect(cargarEnv(variables).IA_MODE).toBe('demo')
  })

  it('rechaza una pregunta con etapa desconocida', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mv-config-'))
    for (const fichero of [
      'limits.yaml',
      'preguntas.yaml',
      'tipos-recuerdo.yaml',
      'alertas.yaml',
      'esquema-recuerdos.v1.json'
    ]) {
      const origen = join(CONFIG_DIR, fichero)
      writeFileSync(join(dir, fichero), readFileSync(origen))
    }
    const preguntas = readFileSync(join(dir, 'preguntas.yaml'), 'utf8')
    writeFileSync(
      join(dir, 'preguntas.yaml'),
      preguntas.replace('etapa: infancia', 'etapa: etapa_inexistente')
    )
    expect(() => cargarConfiguracion(dir)).toThrow(/etapa desconocida/)
  })

  it('rechaza un tipo que referencia un campo ausente en el esquema', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mv-config-'))
    for (const fichero of [
      'limits.yaml',
      'preguntas.yaml',
      'tipos-recuerdo.yaml',
      'alertas.yaml',
      'esquema-recuerdos.v1.json'
    ]) {
      writeFileSync(join(dir, fichero), readFileSync(join(CONFIG_DIR, fichero)))
    }
    const tipos = readFileSync(join(dir, 'tipos-recuerdo.yaml'), 'utf8')
    writeFileSync(
      join(dir, 'tipos-recuerdo.yaml'),
      tipos.replace('camposObligatorios: [titulo, descripcion]', 'camposObligatorios: [titulo, campoInventado]')
    )
    expect(() => cargarConfiguracion(dir)).toThrow(/campoInventado/)
  })

  it('rechaza límites inválidos', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mv-config-'))
    for (const fichero of [
      'limits.yaml',
      'preguntas.yaml',
      'tipos-recuerdo.yaml',
      'alertas.yaml',
      'esquema-recuerdos.v1.json'
    ]) {
      writeFileSync(join(dir, fichero), readFileSync(join(CONFIG_DIR, fichero)))
    }
    const limites = readFileSync(join(dir, 'limits.yaml'), 'utf8')
    writeFileSync(
      join(dir, 'limits.yaml'),
      limites.replace('limitMaximo: 100', 'limitMaximo: 0')
    )
    expect(() => cargarConfiguracion(dir)).toThrow(/limitMaximo/)
  })

  it('no arranca en producción con credenciales de demostración', () => {
    const base = {
      NODE_ENV: 'production',
      REPO_MODE: 'memoria',
      QUEUE_MODE: 'memoria',
      IA_MODE: 'real',
      IA_PROVIDER: 'tokenharbor',
      TOKENHARBOR_API_KEY: 'clave-de-prueba',
      JWT_SECRET: 'un-secreto-largo-y-distinto-de-ejemplo'
    }
    expect(() =>
      cargarEnv({ ...base, ADMIN_DEMO_PASSWORD: 'familiar-demo-2026' })
    ).toThrow(/contraseña de demostración/)
    expect(() =>
      cargarEnv({
        ...base,
        ADMIN_DEMO_PASSWORD: 'otra-clave-larga-2026',
        DEVICE_DEMO_TOKEN: 'demo-dispositivo-madre-2026'
      })
    ).toThrow(/token de dispositivo/)
    expect(() =>
      cargarEnv({
        ...base,
        ADMIN_DEMO_PASSWORD: 'otra-clave-larga-2026',
        DEVICE_DEMO_TOKEN: 'token-de-dispositivo-propio-2026',
        IA_MODE: 'demo',
        IA_PROVIDER: 'fake'
      })
    ).toThrow(/modo demo/)
    expect(() =>
      cargarEnv({
        ...base,
        ADMIN_DEMO_PASSWORD: 'otra-clave-larga-2026',
        DEVICE_DEMO_TOKEN: 'token-de-dispositivo-propio-2026',
        REGISTRO_TOKEN: 'token-de-primer-registro-1234567890'
      })
    ).not.toThrow()
  })
})
