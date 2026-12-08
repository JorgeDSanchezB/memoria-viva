export interface PeticionTranscripcion {
  audio: Buffer | null
  textoAlternativo: string | null
  mime: string | null
}

export interface ResultadoTranscripcion {
  texto: string
  confianza: number
  origen: 'whisper' | 'webspeech' | 'demo'
}

/**
 * Puerto de transcripción. El audio bruto nunca sale del servidor: Whisper
 * corre en local y Web Speech transcribe en el navegador.
 */
export interface Transcriptor {
  readonly modo: string
  transcribir(peticion: PeticionTranscripcion): Promise<ResultadoTranscripcion>
}
