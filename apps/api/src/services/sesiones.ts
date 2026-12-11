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

export interface OpcionesSesion {
  /**
   * Al abrir una conversación se guarda la primera pregunta. Al rotar una
   * sesión caducada no se repite: la persona ya está hablando y una pregunta
   * de apertura en medio del relato solo confunde.
   */
  conPreguntaInicial?: boolean
}

export interface TurnoRegistrado {
  turno: Turno
  /**
   * Sesión en la que quedó el turno. Puede no ser la que envió el cliente:
   * si la suya había caducado, el turno se guarda en una nueva y el cliente
   * debe continuar en esa.
   */
  sesion: SesionEntrevista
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
    tokenDispositivoId: string | null,
    opciones: OpcionesSesion = {}
  ): Promise<SesionEntrevista> {
    await this.consentimiento.exigirActivo(personaId)
    const activa = await this.repos.sesiones.obtenerActivaPorPersona(personaId)
    if (activa) return activa
    const sesion = await this.repos.sesiones.crear({ personaId, tokenDispositivoId })
    const primera =
      opciones.conPreguntaInicial === false ? undefined : this.config.preguntas.preguntas[0]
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
  ): Promise<TurnoRegistrado> {
    const sesion = await this.exigirSesion(personaId, sesionId)
    if (sesion.estado === 'cerrada') {
      throw new ErrorConflicto('La sesión está cerrada. Puedes abrir una nueva.', 'sesion_cerrada')
    }
    await this.consentimiento.exigirActivo(personaId)

    // Tope diario por persona: apagado por defecto (0). Es la red de seguridad
    // si algún día una persona o un dispositivo abusa de la conversación, y es
    // el único límite que sí puede decir "mañana seguimos".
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

    // Primero se valida lo que llega; solo después se toca la sesión. Si algo
    // del audio está mal, no tiene sentido cerrar nada.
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
    }

    const texto = entrada.texto?.trim() || null
    if (!texto && !bytes) {
      throw new ErrorValidacion('Debes hablar o escribir algo para guardar el turno.')
    }

    // Caducar no puede dejar a la persona sin contar. Si su sesión se pasó de
    // duración, de inactividad o de turnos, se cierra y el relato continúa en
    // una nueva: el turno no se pierde y nadie ve un "vuelve mañana" falso.
    const vigente = await this.sesionParaTurno(sesion)

    if (bytes) {
      const guardado = await this.almacen.guardar(bytes, entrada.mime ?? 'audio/webm')
      audioRef = guardado.ref
      audioSha256 = guardado.sha256
    }

    const turno = await this.repos.turnos.crear({
      sesionId: vigente.id,
      rol: 'usuaria',
      estado: 'recibido',
      audioRef,
      audioSha256,
      transcripcion: texto,
      texto: null
    })
    await this.repos.sesiones.tocarActividad(vigente.id, new Date())
    await this.cola.encolarProcesarTurno({ turnoId: turno.id, sesionId: vigente.id, intento: 1 })
    return { turno, sesion: vigente }
  }

  /**
   * Devuelve la sesión en la que debe entrar el turno. Si la recibida ya no
   * sirve, la cierra y abre otra sin pregunta de apertura.
   */
  private async sesionParaTurno(sesion: SesionEntrevista): Promise<SesionEntrevista> {
    const ahora = Date.now()
    const limites = this.config.limites.sesion
    const pasadaDeTiempo = ahora - sesion.iniciadaEn.getTime() > limites.maxDuracionMs
    const abandonada = ahora - sesion.ultimaActividadEn.getTime() > limites.inactividadCierreMs
    const llena = (await this.repos.turnos.contarPorSesion(sesion.id)) >= limites.maxTurnos
    if (!pasadaDeTiempo && !abandonada && !llena) return sesion

    await this.repos.sesiones.cerrar(sesion.id, new Date(), sesion.cierreSugerido)
    return this.crear(sesion.personaId, sesion.tokenDispositivoId, {
      conPreguntaInicial: false
    })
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
