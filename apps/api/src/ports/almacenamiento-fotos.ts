export interface FotoGuardada {
  /** Referencia opaca que se guarda en el recuerdo y se usa en la URL. */
  ref: string
  sha256: string
  bytes: number
  mime: string
}

/**
 * Almacén de fotos de los recuerdos. Las fotos son el material más íntimo del
 * libro, así que viven fuera de la base de datos y se sirven con autorización,
 * nunca con URL pública adivinable.
 */
export interface AlmacenFotos {
  guardar(personaId: string, bytes: Buffer, mime: string): Promise<FotoGuardada>
  obtener(ref: string): Promise<Buffer>
  borrar(ref: string): Promise<void>
  /** URL relativa de la API para mostrar la foto. */
  url(ref: string): string
}
