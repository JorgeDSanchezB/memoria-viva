import type { Repositorios, FiltroRecuerdos } from '../ports/repositorios.js'
import type { Configuracion } from '../config/index.js'
import type { EstadoRecuerdo, Recuerdo, ResultadoCreacionRecuerdo } from '../domain/types.js'
import { RecuerdoFactory } from '../domain/recuerdo-factory.js'
import { ErrorNoEncontrado, ErrorValidacion } from '../domain/errors.js'

export class ServicioRecuerdos {
  private readonly factory: RecuerdoFactory

  constructor(
    private readonly repos: Repositorios,
    private readonly config: Configuracion
  ) {
    this.factory = new RecuerdoFactory(config)
  }

  /**
   * Crea un recuerdo. `estadoInicial` permite que lo que sale de una
   * conversación entre como borrador: lo escribe la IA a partir de lo que ella
   * contó, así que la familia lo revisa antes de que llegue al libro. Un
   * recuerdo con datos inválidos se queda siempre en requiere_revision.
   */
  async crear(
    personaId: string,
    datos: {
      tipo: string
      atributos: Record<string, unknown>
      sesionId?: string | null
      turnoId?: string | null
    },
    opciones: { estadoInicial?: EstadoRecuerdo } = {}
  ): Promise<ResultadoCreacionRecuerdo> {
    const persona = await this.repos.personas.obtenerPorId(personaId)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    const resultado = this.factory.crear({ personaId, ...datos })
    const propuesto = resultado.recuerdo
    const recuerdo =
      opciones.estadoInicial && propuesto.estado !== 'requiere_revision'
        ? { ...propuesto, estado: opciones.estadoInicial }
        : propuesto
    const guardado = await this.repos.recuerdos.crear(recuerdo)
    return { recuerdo: guardado, validacion: resultado.validacion }
  }

  async obtener(id: string): Promise<Recuerdo> {
    const recuerdo = await this.repos.recuerdos.obtenerPorId(id)
    if (!recuerdo) throw new ErrorNoEncontrado('El recuerdo no existe.')
    return recuerdo
  }

  async listar(filtro: FiltroRecuerdos) {
    return this.repos.recuerdos.listar(filtro)
  }

  async actualizar(
    id: string,
    cambios: { tipo?: string; atributos?: Record<string, unknown> }
  ): Promise<ResultadoCreacionRecuerdo> {
    const actual = await this.obtener(id)
    const resultado = this.factory.actualizar(actual, cambios)
    const recuerdo = await this.repos.recuerdos.actualizar(id, {
      tipo: resultado.recuerdo.tipo,
      titulo: resultado.recuerdo.titulo,
      atributos: resultado.recuerdo.atributos,
      erroresValidacion: resultado.recuerdo.erroresValidacion,
      esquemaVersion: resultado.recuerdo.esquemaVersion,
      estado: resultado.recuerdo.estado,
      sensibilidad: resultado.recuerdo.sensibilidad,
      validadoPor: resultado.recuerdo.validadoPor,
      validadoEn: resultado.recuerdo.validadoEn
    })
    if (!recuerdo) throw new ErrorNoEncontrado('El recuerdo no existe.')
    return { recuerdo, validacion: resultado.validacion }
  }

  async validar(id: string, familiarId: string): Promise<Recuerdo> {
    const actual = await this.obtener(id)
    const resultado = this.factory.actualizar(actual, {})
    if (!resultado.validacion.ok) {
      throw new ErrorValidacion(
        'El recuerdo sigue sin ser válido. Revisa los campos marcados.',
        { errores: resultado.validacion.errores }
      )
    }
    const actualizado = await this.repos.recuerdos.actualizar(id, {
      estado: 'listo',
      erroresValidacion: [],
      validadoPor: familiarId,
      validadoEn: new Date()
    })
    if (!actualizado) throw new ErrorNoEncontrado('El recuerdo no existe.')
    return actualizado
  }

  async borrar(id: string): Promise<void> {
    await this.obtener(id)
    await this.repos.recuerdos.borrar(id)
  }

  async contar(personaId: string): Promise<number> {
    return this.repos.recuerdos.contarPorPersona(personaId)
  }
}
