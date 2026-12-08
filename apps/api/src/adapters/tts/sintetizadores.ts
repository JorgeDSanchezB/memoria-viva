import type { SintetizadorVoz, ConfiguracionVoz } from '../../ports/sintetizador-voz.js'
import type { Limites } from '../../config/limits.js'

export class WebSpeechSintetizador implements SintetizadorVoz {
  constructor(private readonly limites: Limites) {}

  configuracion(): ConfiguracionVoz {
    return {
      motor: 'webspeech',
      voz: this.limites.tts.voz,
      rate: this.limites.tts.rate,
      pitch: this.limites.tts.pitch
    }
  }
}

export class PiperSintetizador implements SintetizadorVoz {
  constructor(
    private readonly limites: Limites,
    private readonly url: string
  ) {}

  configuracion(): ConfiguracionVoz {
    return {
      motor: 'piper',
      voz: this.limites.tts.voz,
      rate: this.limites.tts.rate,
      pitch: this.limites.tts.pitch,
      urlAudio: (texto: string) =>
        `${this.url.replace(/\/$/, '')}/tts?texto=${encodeURIComponent(texto.slice(0, 500))}`
    }
  }
}
