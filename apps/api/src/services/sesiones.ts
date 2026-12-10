import type { Repositorios } from '../ports/repositorios.js'
import type { Configuracion } from '../config/index.js'
import type { AlmacenAudio } from '../ports/almacenamiento-audio.js'
import type { PuertoCola } from '../ports/cola.js'
import type { ServicioConsentimiento } from './consentimiento.js'
import type { SesionEntrevista, Turno } from '../domain/types.js'
import {
  ErrorConflicto,
  ErrorNoEncontrado,
  ErrorValidacion,
  ErrorAutorizacion
} from '../domain/errors.js'

export interface EntradaTurno {
  /** Audio ya decodificado (ruta multipart). Tiene prioridad sobre audioBase64. */
  audioBytes?: Buffer | null
  audioBase64?: string | null
  mime?: string | null
  duracionMs?: number | null
  texto?: string | null
}

export class ServicioSesiones {
  constructor(
    private readonly repos: Repositorios,
    private readonly config: Configuracion,
    private readonly almacen: AlmacenAudio,
    private readonly cola: PuertoCola,
    private readonly consentimiento: ServicioConsentimiento
  ) {}

  async crear(
    personaId: string,
    tokenDispositivoId: string | null
  ): Promise<SesionEntrevista> {
    await this.consentimiento.exigirActivo(personaId)
    const activa = await this.repos.sesiones.obtenerActivaPorPersona(personaId)
    if (activa) return activa
    const sesion = await this.repos.sesiones.crear({ personaId, tokenDispositivoId })
    const primera = this.config.preguntas.preguntas[0]
    if (primera) {
      await this.repos.turnos.crear({
        sesionId: sesion.id,
        rol: 'ia',
        estado: 'respondido',
        texto: primera.texto
      })
    }
    return sesion
  }

  async exigirSesion(personaId: string, sesionId: string): Promise<SesionEntrevista> {
    const sesion = await this.repos.sesiones.obtenerPorId(sesionId)
    if (!sesion || sesion.personaId !== personaId) {
      throw new ErrorNoEncontrado('La sesión no existe.')
    }
    return sesion
  }

  async cerrar(personaId: string, sesionId: string): Promise<SesionEntrevista> {
    const sesion = await this.exigirSesion(personaId, sesionId)
    if (sesion.estado === 'cerrada') return sesion
    const cerrada = await this.repos.sesiones.cerrar(sesionId, new Date(), sesion.cierreSugerido)
    if (!cerrada) throw new ErrorNoEncontrado('La sesión no existe.')
    return cerrada
  }

  async registrarTurno(
    personaId: string,
    sesionId: string,
    entrada: EntradaTurno
  ): Promise<Turno> {
    const sesion = await this.exigirSesion(personaId, sesionId)
    if (sesion.estado === 'cerrada') {
      throw new ErrorConflicto('La sesión está cerrada. Puedes abrir una nueva.', 'sesion_cerrada')
    }
    await this.consentimiento.exigirActivo(personaId)

    const duracionSesion = Date.now() - sesion.iniciadaEn.getTime()
    if (duracionSesion > this.config.limites.sesion.maxDuracionMs) {
      await this.repos.sesiones.cerrar(sesionId, new Date(), sesion.cierreSugerido)
      throw new ErrorConflicto(
        'La conversación de hoy ya ha sido muy larga. Descansa; mañana seguimos donde lo dejamos.',
        'sesion_expirada'
      )
    }
    const inactividad = Date.now() - sesion.ultimaActividadEn.getTime()
    if (inactividad > this.config.limites.sesion.inactividadCierreMs) {
      await this.repos.sesiones.cerrar(sesionId, new Date(), sesion.cierreSugerido)
      throw new ErrorConflicto(
        'Ha pasado mucho tiempo desde la última respuesta. Empezamos una conversación nueva.',
        'sesion_inactiva'
      )
    }

    const turnos = await this.repos.turnos.contarPorSesion(sesionId)
    if (turnos >= this.config.limites.sesion.maxTurnos) {
      throw new ErrorConflicto(
        `Se alcanzó el máximo de ${this.config.limites.sesion.maxTurnos} turnos por sesión.`,
        'limite_turnos'
      )
    }
    // Tope diario por persona: apagado por defecto (0). Es la red de seguridad
    // si algún día una persona o un dispositivo abusa de la conversación.
    const topeDiario = this.config.limites.sesion.maxTurnosPorDia
    if (topeDiario > 0) {
      const inicioDelDia = new Date()
      inicioDelDia.setHours(0, 0, 0, 0)
      const usadosHoy = await this.repos.turnos.contarPorPersonaDesde(
        personaId,
        inicioDelDia
      )
      if (usadosHoy >= topeDiario) {
        throw new ErrorConflicto(
          'Por hoy ya hemos hablado bastante. Mañana seguimos con tu historia.',
          'limite_turnos_diario'
        )
      }
    }
    if (
      entrada.duracionMs !== null &&
      entrada.duracionMs !== undefined &&
      entrada.duracionMs > this.config.limites.audio.maxDuracionMs
    ) {
      throw new ErrorValidacion('El audio supera la duración máxima permitida.')
    }

    let audioRef: string | null = null
    let audioSha256: string | null = null
    const bytes = this.bytesDeAudio(entrada)
    if (bytes) {
      const consentimiento = await this.consentimiento.exigirActivo(personaId)
      if (!consentimiento.alcance.audioAlmacenado) {
        throw new ErrorValidacion(
          'El consentimiento de la persona no permite guardar audio. Puedes conversar por texto.'
        )
      }
      if (entrada.mime && !this.config.limites.audio.mimePermitidos.includes(entrada.mime)) {
        throw new ErrorValidacion('El formato de audio no está permitido.')
      }
      if (bytes.length === 0 || bytes.length > this.config.limites.audio.maxBytes) {
        throw new ErrorValidacion('El audio está vacío o supera el tamaño máximo.')
      }
      const guardado = await this.almacen.guardar(bytes, entrada.mime ?? 'audio/webm')
      audioRef = guardado.ref
      audioSha256 = guardado.sha256
    }

    const texto = entrada.texto?.trim() || null
    if (!texto && !audioRef) {
      throw new ErrorValidacion('Debes hablar o escribir algo para guardar el turno.')
    }

    const turno = await this.repos.turnos.crear({
      sesionId,
      rol: 'usuaria',
      estado: 'recibido',
      audioRef,
      audioSha256,
      transcripcion: texto,
      texto: null
    })
    await this.repos.sesiones.tocarActividad(sesionId, new Date())
    await this.cola.encolarProcesarTurno({ turnoId: turno.id, sesionId, intento: 1 })
    return turno
  }

  /** Devuelve los bytes del audio venga por multipart o por base64 heredado. */
  private bytesDeAudio(entrada: EntradaTurno): Buffer | null {
    if (entrada.audioBytes && entrada.audioBytes.length > 0) return entrada.audioBytes
    if (!entrada.audioBase64) return null
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(entrada.audioBase64)) {
      throw new ErrorValidacion('El audio no es base64 válido.')
    }
    return Buffer.from(entrada.audioBase64, 'base64')
  }

  async listarTurnos(
    personaId: string,
    sesionId: string,
    limit: number,
    cursor?: string | null
  ) {
    await this.exigirSesion(personaId, sesionId)
    return this.repos.turnos.listarPorSesion(sesionId, { limit, cursor })
  }

  async listarPorPersona(personaId: string, limit: number, cursor?: string | null) {
    return this.repos.sesiones.listarPorPersona(personaId, { limit, cursor })
  }

  async activa(personaId: string): Promise<SesionEntrevista | null> {
    return this.repos.sesiones.obtenerActivaPorPersona(personaId)
  }

  async exigirConsentimientoParaTexto(personaId: string): Promise<void> {
    const consentimiento = await this.consentimiento.exigirActivo(personaId)
    if (!consentimiento.alcance.conversacionIA) {
      throw new ErrorAutorizacion('El consentimiento no permite enviar texto a la IA.')
    }
  }
}
