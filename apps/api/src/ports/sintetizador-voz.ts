export interface ConfiguracionVoz {
  motor: 'webspeech' | 'piper'
  voz: string
  rate: number
  pitch: number
  urlAudio?: (texto: string) => string
}

/** Puerto de síntesis de voz. La vista decide cómo reproducir según el motor. */
export interface SintetizadorVoz {
  configuracion(): ConfiguracionVoz
}
