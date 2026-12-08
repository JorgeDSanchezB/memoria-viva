import { Ajv2020 } from 'ajv/dist/2020.js'
import type { ValidateFunction } from 'ajv'
import type { Limites } from '../config/limits.js'
import type { EsquemaRecuerdos } from '../config/esquema-recuerdos.js'

export interface ResultadoValidacion {
  ok: boolean
  errores: string[]
  /** True cuando el fallo es de seguridad (tamaño, profundidad, claves peligrosas). */
  seguridad: boolean
}

const CLAVES_PELIGROSAS = new Set(['__proto__', 'constructor', 'prototype'])

/**
 * Comprueba límites de seguridad antes de validar el esquema:
 * tamaño, profundidad, número de atributos, longitud de textos y claves
 * que podrían provocar prototype pollution.
 */
export function validarSeguridadAtributos(
  valor: unknown,
  limites: Limites
): string[] {
  const errores: string[] = []
  let bytes: number
  try {
    bytes = Buffer.byteLength(JSON.stringify(valor), 'utf8')
  } catch {
    return ['Los atributos no son serializables a JSON.']
  }
  if (bytes > limites.recuerdos.maxTamanoAtributosBytes) {
    errores.push(
      `Los atributos ocupan ${bytes} bytes; el máximo es ${limites.recuerdos.maxTamanoAtributosBytes}.`
    )
  }

  const raiz = valor as Record<string, unknown> | null
  if (!raiz || typeof raiz !== 'object' || Array.isArray(raiz)) {
    return ['Los atributos deben ser un objeto JSON.', ...errores]
  }
  if (Object.keys(raiz).length > limites.recuerdos.maxAtributos) {
    errores.push(
      `Demasiados atributos (${Object.keys(raiz).length}); el máximo es ${limites.recuerdos.maxAtributos}.`
    )
  }

  const visitar = (nodo: unknown, profundidad: number, ruta: string): void => {
    if (profundidad > limites.recuerdos.maxProfundidadJson) {
      errores.push(`Profundidad JSON superior a ${limites.recuerdos.maxProfundidadJson} en ${ruta}.`)
      return
    }
    if (typeof nodo === 'string' && nodo.length > limites.recuerdos.maxLongitudTexto) {
      errores.push(`Texto demasiado largo en ${ruta}.`)
      return
    }
    if (Array.isArray(nodo)) {
      nodo.forEach((hijo, i) => visitar(hijo, profundidad + 1, `${ruta}[${i}]`))
      return
    }
    if (nodo && typeof nodo === 'object') {
      for (const [clave, hijo] of Object.entries(nodo as Record<string, unknown>)) {
        if (CLAVES_PELIGROSAS.has(clave)) {
          errores.push(`Clave no permitida "${clave}" en ${ruta}.`)
          continue
        }
        visitar(hijo, profundidad + 1, `${ruta}.${clave}`)
      }
    }
  }
  visitar(valor, 1, 'atributos')

  return errores
}

export class ValidadorEsquemaRecuerdos {
  private readonly validate: ValidateFunction
  private readonly limites: Limites

  constructor(esquema: EsquemaRecuerdos, limites: Limites) {
    this.limites = limites
    const ajv = new Ajv2020({ allErrors: true, strict: false })
    ajv.addFormat('date', /^\d{4}-\d{2}-\d{2}$/)
    this.validate = ajv.compile(esquema as object)
  }

  validar(atributos: Record<string, unknown>): ResultadoValidacion {
    const erroresSeguridad = validarSeguridadAtributos(atributos, this.limites)
    if (erroresSeguridad.length > 0) {
      return { ok: false, errores: erroresSeguridad, seguridad: true }
    }
    const valido = this.validate(atributos)
    if (valido) return { ok: true, errores: [], seguridad: false }
    const errores = (this.validate.errors ?? []).map((e) => {
      const ruta = e.instancePath === '' ? 'atributos' : `atributos${e.instancePath}`
      const params = e.params as Record<string, unknown> | undefined
      const extra =
        params && typeof params.additionalProperty === 'string'
          ? ` (${params.additionalProperty})`
          : ''
      return `${ruta}: ${e.message ?? 'valor inválido'}${extra}`
    })
    return { ok: false, errores, seguridad: false }
  }

  camposSensibles(): string[] {
    const esquema = this.validate.schema as EsquemaRecuerdos
    return Object.entries(esquema.properties)
      .filter(([, def]) => def['x-sensible'] === true)
      .map(([clave]) => clave)
  }
}
