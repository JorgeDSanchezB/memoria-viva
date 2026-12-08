import { randomUUID } from 'node:crypto'
import type { Repositorios } from '../ports/repositorios.js'
import type { Configuracion } from '../config/index.js'
import type { EntrevistadorIA } from '../ports/entrevistador-ia.js'
import type { Transcriptor } from '../ports/transcriptor.js'
import type { AlmacenAudio } from '../ports/almacenamiento-audio.js'
import type { ServicioConsentimiento } from './consentimiento.js'
import type { Turno } from '../domain/types.js'
import { DetectorAngustia } from '../domain/detector-angustia.js'
import { construirPrompt, calcularBackoffMs, ejecutarConReintentos } from '../domain/ia.js'
import { ErrorIA } from '../domain/errors.js'

export interface ResultadoProcesado {
  ok: boolean
  intentos: number
  errorCodigo: string | null
}

/**
 * Procesa un turno guardado: transcribe (sin perder el audio), pide la
 * siguiente pregunta al puerto de IA y guarda la respuesta. Si la IA falla,
 * el turno queda en requiere_revision y la conversación no se bloquea.
 */
export class ProcesadorTurnos {
  private readonly detector: DetectorAngustia

  constructor(
    private readonly repos: Repositorios,
    private readonly config: Configuracion,
    private readonly entrevistador: EntrevistadorIA,
    private readonly transcriptor: Transcriptor,
    private readonly almacen: AlmacenAudio,
    private readonly consentimiento: ServicioConsentimiento
  ) {
    this.detector = new DetectorAngustia(config.alertas)
  }

  async procesar(turnoId: string): Promise<ResultadoProcesado> {
    const turno = await this.repos.turnos.obtenerPorId(turnoId)
    if (!turno) {
      return { ok: false, intentos: 0, errorCodigo: 'turno_inexistente' }
    }
    if (turno.estado === 'respondido') {
      return { ok: true, intentos: turno.intentos, errorCodigo: null }
    }
    const sesion = await this.repos.sesiones.obtenerPorId(turno.sesionId)
    if (!sesion) {
      return this.fallar(turno, 0, 'sesion_inexistente')
    }
    const persona = await this.repos.personas.obtenerPorId(sesion.personaId)
    if (!persona) {
      return this.fallar(turno, 0, 'persona_inexistente')
    }

    const consentimiento = await this.consentimiento.vigente(persona.id)
    if (!consentimiento || !consentimiento.alcance.conversacionIA) {
      return this.fallar(turno, 0, 'consentimiento_revocado')
    }

    let transcripcion = turno.transcripcion
    let intentosStt = 0
    if (!transcripcion) {
      if (!turno.audioRef) {
        return this.fallar(turno, 0, 'stt_sin_audio')
      }
      try {
        const audio = await this.almacen.obtener(turno.audioRef)
        const resultado = await ejecutarConReintentos(
          () => {
            intentosStt += 1
            return this.transcriptor.transcribir({ audio, textoAlternativo: null, mime: null })
          },
          this.config.limites.ia.maxReintentos,
          (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
          (intento) => calcularBackoffMs(intento, this.config.limites)
        )
        transcripcion = resultado.resultado.texto
        intentosStt = resultado.intentos
        await this.repos.turnos.actualizar(turno.id, {
          transcripcion,
          confianza: resultado.resultado.confianza,
          intentos: intentosStt
        })
      } catch (error) {
        return this.fallar(
          turno,
          intentosStt || 1,
          error instanceof Error ? error.message.slice(0, 60) : 'stt_error'
        )
      }
    }

    const deteccion = this.detector.detectar(transcripcion)
    const historial = await this.repos.turnos.listarHistorial(
      sesion.id,
      this.config.limites.ia.maxEntradasHistorial * 2
    )
    const entradas = historial
      .filter((t) => t.id !== turno.id)
      .map((t) => ({
        rol: t.rol,
        texto: t.rol === 'usuaria' ? t.transcripcion ?? '' : t.texto ?? ''
      }))
      .filter((e) => e.texto.trim().length > 0)
      .slice(-this.config.limites.ia.maxEntradasHistorial)

    const totalTurnos = await this.repos.turnos.contarPorSesion(sesion.id)
    const turnosUsuaria = Math.floor(totalTurnos / 2)
    const indicePregunta = turnosUsuaria % this.config.preguntas.preguntas.length
    const preguntaSugerida = this.config.preguntas.preguntas[indicePregunta].texto

    let intentosIa = 0
    try {
      const resultado = await ejecutarConReintentos(
        () => {
          intentosIa += 1
          return this.entrevistador.entrevistar({
            nombrePersona: persona.nombre,
            etapaActual: this.config.preguntas.preguntas[indicePregunta].etapa,
            preguntaSugerida,
            historial: entradas,
            senalesAngustia: deteccion.senales
          })
        },
        this.config.limites.ia.maxReintentos,
        (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        (intento) => calcularBackoffMs(intento, this.config.limites)
      )
      intentosIa = resultado.intentos
      const respuesta = resultado.resultado

      await this.repos.turnos.crear({
        sesionId: sesion.id,
        rol: 'ia',
        estado: 'respondido',
        texto: respuesta.pregunta
      })
      await this.repos.turnos.actualizar(turno.id, {
        estado: 'respondido',
        intentos: intentosIa + intentosStt,
        errorCodigo: null,
        procesadoEn: new Date()
      })
      await this.repos.sesiones.tocarActividad(sesion.id, new Date())

      if (respuesta.cierreSugerido || deteccion.detectada) {
        await this.repos.sesiones.sugerirCierre(sesion.id)
        await this.repos.alertas.crear({
          id: randomUUID(),
          personaId: persona.id,
          sesionId: sesion.id,
          turnoId: turno.id,
          nivel: 'cuidado',
          tipo: 'senal_angustia',
          mensaje: deteccion.detectada
            ? `Se detectaron señales de angustia: ${deteccion.senales.join(', ')}.`
            : 'La entrevistadora sugirió cerrar la sesión por cuidado.',
          resueltaEn: null,
          createdAt: new Date()
        })
      }
      return { ok: true, intentos: intentosIa + intentosStt, errorCodigo: null }
    } catch (error) {
      const codigo =
        error instanceof ErrorIA
          ? `ia_${error.tipo}`
          : error instanceof Error
            ? error.message.slice(0, 60)
            : 'ia_error'
      return this.fallar(turno, intentosIa || 1, codigo)
    }
  }

  private async fallar(
    turno: Turno,
    intentos: number,
    errorCodigo: string
  ): Promise<ResultadoProcesado> {
    await this.repos.turnos.actualizar(turno.id, {
      estado: 'requiere_revision',
      intentos: Math.max(intentos, turno.intentos),
      errorCodigo
    })
    return { ok: false, intentos, errorCodigo }
  }

  /** Prompt efectivo, expuesto para pruebas de que no viajan datos sensibles. */
  promptDe(turno: Turno, senales: string[] = []) {
    const historial = [
      { rol: 'usuaria' as const, texto: turno.transcripcion ?? '' }
    ]
    return construirPrompt(
      {
        nombrePersona: 'Persona',
        etapaActual: this.config.preguntas.preguntas[0].etapa,
        preguntaSugerida: this.config.preguntas.preguntas[0].texto,
        historial,
        senalesAngustia: senales
      },
      this.config.limites
    )
  }
}
