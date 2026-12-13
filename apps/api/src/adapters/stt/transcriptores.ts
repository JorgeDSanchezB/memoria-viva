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
 * Transcriptor de demostración: usa el texto que el navegador ya transcribió
 * (igual que WebSpeech) y lo etiqueta como demo. Permite usar la aplicación sin
 * motor de voz instalado, pero no inventa una respuesta cuando no llegó texto:
 * si no hay transcripción, el turno queda para revisión y el audio se conserva.
 */
export class DemoTranscriptor implements Transcriptor {
  readonly modo = 'demo'

  async transcribir(peticion: PeticionTranscripcion): Promise<ResultadoTranscripcion> {
    const alternativo = peticion.textoAlternativo?.trim()
    if (alternativo) {
      return { texto: alternativo, confianza: 1, origen: 'demo' }
    }
    if (!peticion.audio || peticion.audio.length === 0) {
      throw new ErrorDominio('stt_sin_audio', 'No hay audio que transcribir.')
    }
    /*
     * Sin motor de voz no hay transcripción posible, y aquí se acabó inventar
     * una: el texto de relleno acababa en el archivo familiar como si fuera
     * algo que la persona había contado. El audio queda guardado y el turno
     * pide que se repita por escrito.
     */
    throw new ErrorDominio(
      'stt_sin_texto',
      'El navegador no transcribió la voz y no hay motor de voz configurado. El audio queda guardado.'
    )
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
