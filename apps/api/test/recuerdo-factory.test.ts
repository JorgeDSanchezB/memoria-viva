import { describe, it, expect } from 'vitest'
import { cargarConfiguracion } from '../src/config/index.js'
import { RecuerdoFactory } from '../src/domain/recuerdo-factory.js'
import { ErrorValidacion } from '../src/domain/errors.js'
import { CONFIG_DIR } from './helpers.js'

const config = cargarConfiguracion(CONFIG_DIR)
const factory = new RecuerdoFactory(config)

const base = {
  titulo: 'Una mañana en la cocina',
  descripcion: 'Mi madre preparaba el café con leche antes de que saliera el sol.',
  etapa: 'infancia'
}

describe('RecuerdoFactory', () => {
  it('crea un recuerdo válido en estado listo', () => {
    const { recuerdo, validacion } = factory.crear({
      personaId: '11111111-1111-4111-8111-111111111111',
      tipo: 'anecdota',
      atributos: base
    })
    expect(validacion.ok).toBe(true)
    expect(recuerdo.estado).toBe('listo')
    expect(recuerdo.sensibilidad).toBe('normal')
    expect(recuerdo.esquemaVersion).toBe('v1')
  })

  it('marca como íntimo cuando hay notas privadas', () => {
    const { recuerdo } = factory.crear({
      personaId: '11111111-1111-4111-8111-111111111111',
      tipo: 'anecdota',
      atributos: { ...base, notasPrivadas: 'Datos de salud que no se envían a la IA.' }
    })
    expect(recuerdo.sensibilidad).toBe('intimo')
  })

  it('envía a cuarentena un atributo desconocido en lugar de descartarlo', () => {
    const { recuerdo, validacion } = factory.crear({
      personaId: '11111111-1111-4111-8111-111111111111',
      tipo: 'anecdota',
      atributos: { ...base, campoDesconocido: 'valor' }
    })
    expect(validacion.ok).toBe(false)
    expect(recuerdo.estado).toBe('requiere_revision')
    expect(recuerdo.erroresValidacion.join(' ')).toMatch(/campoDesconocido/)
  })

  it('envía a cuarentena un campo obligatorio ausente', () => {
    const { recuerdo } = factory.crear({
      personaId: '11111111-1111-4111-8111-111111111111',
      tipo: 'anecdota',
      atributos: { titulo: 'Sin descripción', etapa: 'infancia' }
    })
    expect(recuerdo.estado).toBe('requiere_revision')
  })

  it('rechaza con 422 una clave de prototype pollution', () => {
    const atributos = JSON.parse(
      '{"titulo":"Título","descripcion":"Descripción","etapa":"infancia","__proto__":{"contaminado":true}}'
    ) as Record<string, unknown>
    expect(() =>
      factory.crear({
        personaId: '11111111-1111-4111-8111-111111111111',
        tipo: 'anecdota',
        atributos
      })
    ).toThrow(ErrorValidacion)
  })

  it('rechaza con 422 una profundidad JSON excesiva', () => {
    expect(() =>
      factory.crear({
        personaId: '11111111-1111-4111-8111-111111111111',
        tipo: 'anecdota',
        atributos: {
          ...base,
          anidado: { a: { b: { c: { d: { e: 1 } } } } }
        }
      })
    ).toThrow(/Profundidad/)
  })

  it('rechaza con 422 un texto que supera el máximo', () => {
    expect(() =>
      factory.crear({
        personaId: '11111111-1111-4111-8111-111111111111',
        tipo: 'anecdota',
        atributos: { ...base, descripcion: 'x'.repeat(5000) }
      })
    ).toThrow(/demasiado largo/)
  })

  it('rechaza un tipo que no está en configuración', () => {
    expect(() =>
      factory.crear({
        personaId: '11111111-1111-4111-8111-111111111111',
        tipo: 'tipoInventado',
        atributos: base
      })
    ).toThrow(/no está configurado/)
  })
})
