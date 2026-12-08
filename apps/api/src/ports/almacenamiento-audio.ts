export interface AudioGuardado {
  ref: string
  sha256: string
  bytes: number
}

/** Puerto de almacenamiento de audio. El audio bruto nunca se pierde. */
export interface AlmacenAudio {
  guardar(bytes: Buffer, mime: string): Promise<AudioGuardado>
  obtener(ref: string): Promise<Buffer>
  borrar(ref: string): Promise<void>
  url(ref: string): string
}
