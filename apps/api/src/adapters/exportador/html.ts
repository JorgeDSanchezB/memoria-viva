import type {
  BloqueCapitulo,
  DocumentoLibro,
  ExportadorLibro
} from '../../ports/exportador-libro.js'

export class ExportadorHtmlLibro implements ExportadorLibro {
  readonly formato = 'html' as const

  async exportar(documento: DocumentoLibro): Promise<Buffer> {
    const capitulos = documento.capitulos
      .map(
        (capitulo) => `
    <section class="capitulo">
      <h2>${escape(capitulo.titulo)}</h2>
      ${capitulo.bloques
        .map((bloque) => renderBloque(bloque))
        .join('\n      ')}
    </section>`
      )
      .join('\n')
    const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(documento.titulo)}</title>
  <style>
    :root { color-scheme: light; }
    body { font-family: Georgia, "Times New Roman", serif; line-height: 1.6; color: #1f2937; margin: 0 auto; max-width: 46rem; padding: 2rem; }
    h1 { font-size: 2rem; margin-bottom: .25rem; }
    .meta { color: #4b5563; margin-bottom: 2rem; }
    h2 { font-size: 1.4rem; margin-top: 2rem; border-bottom: 1px solid #d1d5db; padding-bottom: .25rem; }
    .detalle { margin: .25rem 0; }
    .detalle .etiqueta { font-weight: 600; }
    figure { margin: 1rem 0; text-align: center; }
    figure img { max-width: 100%; border-radius: 6px; }
    @media print { body { padding: 0; } h2 { break-after: avoid; } }
  </style>
</head>
<body>
  <header>
    <h1>${escape(documento.titulo)}</h1>
    <p class="meta">Historia de vida de ${escape(documento.persona)}. Generado el ${escape(documento.generadoEn)}.</p>
  </header>
  ${capitulos}
</body>
</html>`
    return Buffer.from(html, 'utf8')
  }

  mimeType(): string {
    return 'text/html; charset=utf-8'
  }

  nombreArchivo(): string {
    return 'libro-de-recuerdos.html'
  }
}

function renderBloque(bloque: BloqueCapitulo): string {
  if (bloque.tipo === 'titulo') {
    return `<h3>${escape(bloque.texto)}</h3>`
  }
  if (bloque.tipo === 'imagen') {
    if (!bloque.imagen) return ''
    const base64 = bloque.imagen.datos.toString('base64')
    return `<figure><img src="data:${bloque.imagen.mime};base64,${base64}" alt="" loading="lazy"></figure>`
  }
  if (bloque.tipo === 'parrafo') {
    return `<p>${escape(bloque.texto)}</p>`
  }
  return `<p class="detalle"><span class="etiqueta">${escape(bloque.etiqueta ?? 'Detalle')}:</span> ${escape(bloque.texto)}</p>`
}


function escape(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
