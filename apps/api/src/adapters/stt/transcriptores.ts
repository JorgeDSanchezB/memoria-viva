import type { Transcriptor, PeticionTranscripcion, ResultadoTranscripcion } from '../../ports/transcriptor.js'
import { ErrorDominio } from '../../domain/errors.js'

/** Usa el texto que el navegador ya ha transcrito (Web Speech API). */
export class WebSpeechTranscriptor implements Transcriptor {
  readonly modo = 'webspeech'

  async transcribir(peticion: PeticionTranscripcion): Promise<ResultadoTranscripcion> {
    if (!peticion.textoAlternativo?.trim()) {
      throw new ErrorDominio(
        'stt_sin_texto',
        'No se recibió texto transcrito. El audio queda guardado para reintentar.'
      )
    }
    return {
      texto: peticion.textoAlternativo.trim(),
      confianza: 1,
      origen: 'webspeech'
    }
  }
}

/**
 * Transcriptor de demostración: mismo contrato que WebSpeech pero etiquetado
 * como demo. Permite usar la aplicación sin motor de voz instalado.
 */
export class DemoTranscriptor implements Transcriptor {
  readonly modo = 'demo'

  /**
   * Texto que se devuelve cuando el navegador no ha transcrito nada. Va marcado
   * como demo a propósito: así el recorrido completo (turno → recuerdo) se
   * puede probar sin motor de voz, y quien lo lea sabe que no es lo que dijo la
   * persona.
   */
  static readonly TEXTO_DEMO =
    'Esto es una respuesta de ejemplo del modo demostración, porque este navegador no ha transcrito la voz.'

  async transcribir(peticion: PeticionTranscripcion): Promise<ResultadoTranscripcion> {
    const alternativo = peticion.textoAlternativo?.trim()
    if (alternativo) {
      return { texto: alternativo, confianza: 1, origen: 'demo' }
    }
    if (!peticion.audio || peticion.audio.length === 0) {
      throw new ErrorDominio('stt_sin_audio', 'No hay audio que transcribir.')
    }
    // Sin motor de voz no hay transcripción real: se devuelve el texto de demo
    // en vez de dejar el turno en requiere_revision y romper la conversación.
    return {
      texto: DemoTranscriptor.TEXTO_DEMO,
      confianza: 0,
      origen: 'demo'
    }
  }
}

/**
 * Adaptador para un servicio local faster-whisper. El audio se envía solo al
 * servicio local, nunca a un tercero. Si el servicio falla, el turno se reintenta.
 */
export class WhisperLocalTranscriptor implements Transcriptor {
  readonly modo = 'whisper'

  constructor(private readonly url: string, private readonly timeoutMs = 30000) {}

  async transcribir(peticion: PeticionTranscripcion): Promise<ResultadoTranscripcion> {
    if (!peticion.audio) {
      throw new ErrorDominio('stt_sin_audio', 'No hay audio para transcribir.')
    }
    const formulario = new FormData()
    formulario.append('file', new Blob([peticion.audio]), 'audio.webm')
    let respuesta: Response
    try {
      respuesta = await fetch(`${this.url.replace(/\/$/, '')}/transcriptions`, {
        method: 'POST',
        body: formulario,
        signal: AbortSignal.timeout(this.timeoutMs)
      })
    } catch {
      throw new ErrorDominio('stt_no_disponible', 'El servicio de transcripción no responde.', 503)
    }
    if (!respuesta.ok) {
      throw new ErrorDominio('stt_error', 'El servicio de transcripción devolvió un error.', 503)
    }
    const cuerpo = (await respuesta.json()) as { text?: string; confidence?: number }
    if (!cuerpo.text?.trim()) {
      throw new ErrorDominio('stt_vacio', 'La transcripción llegó vacía.', 503)
    }
    return {
      texto: cuerpo.text.trim(),
      confianza: typeof cuerpo.confidence === 'number' ? cuerpo.confidence : 0,
      origen: 'whisper'
    }
  }
}
