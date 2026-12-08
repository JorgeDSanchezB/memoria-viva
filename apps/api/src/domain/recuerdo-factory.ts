import { randomUUID } from 'node:crypto'
import type { Configuracion } from '../config/index.js'
import type { Recuerdo, ResultadoCreacionRecuerdo } from './types.js'
import { ErrorValidacion } from './errors.js'

export interface DatosNuevoRecuerdo {
  personaId: string
  tipo: string
  atributos: Record<string, unknown>
  sesionId?: string | null
  turnoId?: string | null
}

/**
 * Fábrica de recuerdos: valida contra el esquema versionado y decide el estado.
 * - Esquema válido -> listo.
 * - Dato inválido -> requiere_revision (cuarentena), nunca descarte silencioso.
 * - Riesgo de seguridad (prototype pollution, tamaño, profundidad) -> 422.
 *
 * Se usa una fábrica (y no un builder) porque hay una sola operación de
 * creación con validación y cálculo de estado; un builder añadiría estado
 * mutable sin aportar nada.
 */
export class RecuerdoFactory {
  constructor(private readonly config: Configuracion) {}

  crear(datos: DatosNuevoRecuerdo): ResultadoCreacionRecuerdo {
    const tipo = this.config.tipos.tipos.find((t) => t.id === datos.tipo)
    if (!tipo) {
      throw new ErrorValidacion(`El tipo de recuerdo "${datos.tipo}" no está configurado.`)
    }
    const validacion = this.config.validador.validar(datos.atributos)
    if (validacion.seguridad) {
      throw new ErrorValidacion(
        `Los atributos no superan las reglas de seguridad: ${validacion.errores.join(' ')}`,
        { errores: validacion.errores }
      )
    }

    const faltantes = tipo.camposObligatorios.filter((campo) => {
      const valor = datos.atributos[campo]
      return valor === undefined || valor === null || valor === '' ||
        (Array.isArray(valor) && valor.length === 0)
    })
    const errores = [...validacion.errores]
    if (faltantes.length > 0) {
      errores.push(
        `Faltan campos obligatorios para el tipo "${tipo.id}": ${faltantes.join(', ')}.`
      )
    }
    const ok = errores.length === 0

    const tituloBruto = datos.atributos['titulo']
    const titulo =
      typeof tituloBruto === 'string' && tituloBruto.trim().length > 0
        ? tituloBruto.trim().slice(0, 200)
        : 'Recuerdo pendiente de revisión'

    const sensibles = this.config.validador.camposSensibles()
    const sensibilidad = sensibles.some((campo) => {
      const valor = datos.atributos[campo]
      return valor !== undefined && valor !== null && valor !== ''
    })
      ? 'intimo'
      : 'normal'

    const ahora = new Date()
    const recuerdo: Recuerdo = {
      id: randomUUID(),
      personaId: datos.personaId,
      sesionId: datos.sesionId ?? null,
      turnoId: datos.turnoId ?? null,
      capituloId: null,
      tipo: tipo.id,
      titulo,
      atributos: datos.atributos,
      erroresValidacion: errores,
      esquemaVersion: this.config.esquema.version,
      estado: ok ? 'listo' : 'requiere_revision',
      sensibilidad,
      validadoPor: null,
      validadoEn: null,
      createdAt: ahora,
      updatedAt: ahora
    }
    return { recuerdo, validacion: { ok, errores } }
  }

  actualizar(
    actual: Recuerdo,
    cambios: { tipo?: string; atributos?: Record<string, unknown> }
  ): ResultadoCreacionRecuerdo {
    const tipo = cambios.tipo ?? actual.tipo
    const atributos = cambios.atributos ?? actual.atributos
    const creado = this.crear({
      personaId: actual.personaId,
      tipo,
      atributos,
      sesionId: actual.sesionId,
      turnoId: actual.turnoId
    })
    const recuerdo: Recuerdo = {
      ...creado.recuerdo,
      id: actual.id,
      capituloId: actual.capituloId,
      createdAt: actual.createdAt,
      validadoPor: creado.recuerdo.estado === 'listo' ? actual.validadoPor : null,
      validadoEn: creado.recuerdo.estado === 'listo' ? actual.validadoEn : null
    }
    return { recuerdo, validacion: creado.validacion }
  }
}
