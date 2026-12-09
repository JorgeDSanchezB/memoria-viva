import PDFDocument from 'pdfkit'
import type {
  DocumentoLibro,
  ExportadorLibro
} from '../../ports/exportador-libro.js'

/**
 * Exportación PDF con pdfkit. Usa Helvetica, que cubre el alfabeto español.
 * El documento estructurado se genera una sola vez y se comparte con HTML.
 */
export class ExportadorPdfLibro implements ExportadorLibro {
  readonly formato = 'pdf' as const

  async exportar(documento: DocumentoLibro): Promise<Buffer> {
    const chunks: Buffer[] = []
    const doc = new PDFDocument({
      size: 'A5',
      margins: { top: 48, bottom: 48, left: 48, right: 48 },
      bufferPages: true
    })
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    const fin = new Promise<void>((resolve) => doc.on('end', resolve))

    doc.font('Helvetica-Bold').fontSize(20).text(documento.titulo, { align: 'center' })
    doc.moveDown(0.3)
    doc.font('Helvetica').fontSize(11).fillColor('#4b5563')
    doc.text(`Historia de vida de ${documento.persona}`, { align: 'center' })
    doc.text(`Generado el ${documento.generadoEn}`, { align: 'center' })
    doc.fillColor('#1f2937')

    for (const capitulo of documento.capitulos) {
      doc.addPage()
      doc.font('Helvetica-Bold').fontSize(15).text(capitulo.titulo, { underline: true })
      doc.moveDown(0.6)
      doc.font('Helvetica').fontSize(11)
      for (const bloque of capitulo.bloques) {
        if (bloque.tipo === 'titulo') {
          doc.font('Helvetica-Bold').fontSize(12).text(bloque.texto)
          doc.moveDown(0.2)
          doc.font('Helvetica').fontSize(11)
        } else if (bloque.tipo === 'imagen') {
          if (bloque.imagen) {
            try {
              doc.image(bloque.imagen.datos, { fit: [300, 220], align: 'center' })
              doc.moveDown(0.4)
            } catch {
              // Una foto ilegible no debe impedir exportar el libro.
            }
          }
        } else if (bloque.tipo === 'parrafo') {
          doc.text(bloque.texto, { lineGap: 3 })
          doc.moveDown(0.25)
        } else {
          doc.font('Helvetica-Bold').fontSize(10).text(`${bloque.etiqueta ?? 'Detalle'}: `, { continued: true })
          doc.font('Helvetica').fontSize(10).text(bloque.texto)
          doc.moveDown(0.1)
          doc.font('Helvetica').fontSize(11)
        }
      }
    }

    doc.end()
    await fin
    return Buffer.concat(chunks)
  }

  mimeType(): string {
    return 'application/pdf'
  }

  nombreArchivo(): string {
    return 'libro-de-recuerdos.pdf'
  }
}
