export interface BloqueCapitulo {
  tipo: 'titulo' | 'parrafo' | 'detalle' | 'imagen'
  etiqueta?: string
  texto: string
  /** Solo para tipo «imagen»: bytes ya resueltos, listos para incrustar. */
  imagen?: { datos: Buffer; mime: string }
}

export interface DocumentoCapitulo {
  numero: number
  titulo: string
  bloques: BloqueCapitulo[]
}

export interface DocumentoLibro {
  titulo: string
  persona: string
  generadoEn: string
  capitulos: DocumentoCapitulo[]
}

export type FormatoExportacion = 'html' | 'pdf'

/** Puerto de exportación. HTML y PDF comparten el mismo documento estructurado. */
export interface ExportadorLibro {
  readonly formato: FormatoExportacion
  exportar(documento: DocumentoLibro): Promise<Buffer>
  mimeType(): string
  nombreArchivo(): string
}
