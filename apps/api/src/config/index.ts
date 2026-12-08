import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse as parseYaml } from 'yaml'
import { z } from 'zod'
import { limitesSchema, type Limites } from './limits.js'
import { bancoPreguntasSchema, type BancoPreguntas } from './preguntas.js'
import { tiposRecuerdoSchema, type TiposRecuerdoConfig } from './tipos-recuerdo.js'
import { alertasConfigSchema, type AlertasConfig } from './alertas.js'
import {
  esquemaRecuerdosSchema,
  type EsquemaRecuerdos
} from './esquema-recuerdos.js'
import { ValidadorEsquemaRecuerdos } from '../domain/validacion-atributos.js'

export interface Configuracion {
  limites: Limites
  preguntas: BancoPreguntas
  tipos: TiposRecuerdoConfig
  alertas: AlertasConfig
  esquema: EsquemaRecuerdos
  validador: ValidadorEsquemaRecuerdos
  rutaEsquema: string
}

function leerYaml<T>(ruta: string, schema: z.ZodType<T>): T {
  const crudo = readFileSync(ruta, 'utf8')
  const parseado = parseYaml(crudo)
  const resultado = schema.safeParse(parseado)
  if (!resultado.success) {
    const detalles = resultado.error.issues
      .map((i) => `${i.path.join('.') || 'raíz'}: ${i.message}`)
      .join('\n - ')
    throw new Error(`Configuración inválida en ${ruta}:\n - ${detalles}`)
  }
  return resultado.data
}

function leerEsquema(ruta: string): EsquemaRecuerdos {
  const crudo = readFileSync(ruta, 'utf8')
  const resultado = esquemaRecuerdosSchema.safeParse(JSON.parse(crudo))
  if (!resultado.success) {
    const detalles = resultado.error.issues
      .map((i) => `${i.path.join('.') || 'raíz'}: ${i.message}`)
      .join('\n - ')
    throw new Error(`Esquema de recuerdos inválido en ${ruta}:\n - ${detalles}`)
  }
  return resultado.data
}

/**
 * Carga y valida toda la configuración de negocio. Cualquier error detiene el
 * arranque: nunca se arranca con preguntas o límites inválidos.
 */
export function cargarConfiguracion(dir: string, rutaEsquemaPersonalizada?: string): Configuracion {
  const base = resolve(dir)
  const limites = leerYaml(resolve(base, 'limits.yaml'), limitesSchema)
  const preguntas = leerYaml(resolve(base, 'preguntas.yaml'), bancoPreguntasSchema)
  const tipos = leerYaml(resolve(base, 'tipos-recuerdo.yaml'), tiposRecuerdoSchema)
  const alertas = leerYaml(resolve(base, 'alertas.yaml'), alertasConfigSchema)
  const rutaEsquema = rutaEsquemaPersonalizada
    ? resolve(rutaEsquemaPersonalizada)
    : resolve(base, 'esquema-recuerdos.v1.json')
  const esquema = leerEsquema(rutaEsquema)

  const campos = new Set(Object.keys(esquema.properties))
  for (const campo of esquema.required) {
    if (!campos.has(campo)) {
      throw new Error(`El esquema exige "${campo}" pero no está declarado en properties.`)
    }
  }
  for (const tipo of tipos.tipos) {
    for (const campo of [...tipo.camposObligatorios, ...tipo.camposOpcionales]) {
      if (!campos.has(campo)) {
        throw new Error(
          `El tipo de recuerdo "${tipo.id}" referencia el campo "${campo}" que no existe en el esquema.`
        )
      }
    }
  }
  if (!tipos.tipos.some((t) => t.id === 'anecdota')) {
    throw new Error('Debe existir al menos el tipo de recuerdo "anecdota".')
  }

  const validador = new ValidadorEsquemaRecuerdos(esquema, limites)
  return { limites, preguntas, tipos, alertas, esquema, validador, rutaEsquema }
}

export type { Limites, BancoPreguntas, TiposRecuerdoConfig, AlertasConfig, EsquemaRecuerdos }
