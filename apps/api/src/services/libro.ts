import { randomUUID } from 'node:crypto'
import type { Repositorios } from '../ports/repositorios.js'
import type { Configuracion } from '../config/index.js'
import type { ExportadorLibro, DocumentoLibro, DocumentoCapitulo, BloqueCapitulo } from '../ports/exportador-libro.js'
import type { AlmacenFotos } from '../ports/almacenamiento-fotos.js'
import type { RedactorLibro } from '../ports/redactor-libro.js'
import type { Recuerdo, Capitulo, Persona } from '../domain/types.js'
import { ErrorNoEncontrado } from '../domain/errors.js'

export type { DocumentoLibro }

export interface OpcionesServicioLibro {
  redactor?: RedactorLibro
  fotos?: AlmacenFotos
}

export class ServicioLibro {
  private readonly redactor?: RedactorLibro
  private readonly fotos?: AlmacenFotos

  constructor(
    private readonly repos: Repositorios,
    private readonly config: Configuracion,
    private readonly exportadores: Record<'html' | 'pdf', ExportadorLibro>,
    opciones: OpcionesServicioLibro = {}
  ) {
    this.redactor = opciones.redactor
    this.fotos = opciones.fotos
  }

  async generar(personaId: string): Promise<{ libroId: string; capitulos: number }> {
    const persona = await this.repos.personas.obtenerPorId(personaId)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    const limite =
      this.config.limites.capitulos.max * this.config.limites.capitulos.maxRecuerdosPorCapitulo
    const recuerdos = await this.repos.recuerdos.listarListos(personaId, limite)
    const anterior = await this.repos.libros.obtenerUltimoPorPersona(personaId)
    const libro = await this.repos.libros.crear({
      id: randomUUID(),
      personaId,
      titulo: `La historia de ${persona.nombre}`,
      estado: 'generando',
      version: (anterior?.version ?? 0) + 1,
      generadoEn: null,
      createdAt: new Date(),
      updatedAt: new Date()
    })

    await this.repos.recuerdos.desvincularCapitulos(personaId)
    await this.repos.capitulos.borrarPorPersona(personaId)

    const porEtapa = new Map<string, Recuerdo[]>()
    for (const recuerdo of recuerdos) {
      const etapa = String(recuerdo.atributos['etapa'] ?? '')
      const lista = porEtapa.get(etapa) ?? []
      lista.push(recuerdo)
      porEtapa.set(etapa, lista)
    }

    let numero = 0
    for (const etapa of this.config.preguntas.etapas) {
      if (numero >= this.config.limites.capitulos.max) break
      const grupo = porEtapa.get(etapa.id)
      if (!grupo || grupo.length === 0) continue
      numero += 1
      const capitulo: Capitulo = {
        id: randomUUID(),
        personaId,
        numero,
        titulo: etapa.titulo,
        texto: null,
        estado: 'listo',
        createdAt: new Date(),
        updatedAt: new Date()
      }
      await this.repos.capitulos.crear(capitulo)
      const seleccion = grupo.slice(0, this.config.limites.capitulos.maxRecuerdosPorCapitulo)
      for (const recuerdo of seleccion) {
        await this.repos.recuerdos.actualizar(recuerdo.id, { capituloId: capitulo.id })
      }
      const texto = await this.redactarCapitulo(persona, etapa.titulo, seleccion)
      if (texto) {
        await this.repos.capitulos.actualizar(capitulo.id, { texto })
      }
    }

    const actualizado = await this.repos.libros.actualizar(libro.id, {
      estado: 'listo',
      generadoEn: new Date()
    })
    if (!actualizado) throw new ErrorNoEncontrado('El libro no existe.')
    return { libroId: libro.id, capitulos: numero }
  }

  /**
   * Redacta el capítulo con el proveedor configurado. Nunca lanza: si la IA
   * falla, el capítulo se queda sin texto y se exporta con los recuerdos tal
   * cual, que es mejor que un libro que no se puede generar.
   */
  private async redactarCapitulo(
    persona: Persona,
    etapa: string,
    recuerdos: Recuerdo[]
  ): Promise<string | null> {
    if (!this.redactor || recuerdos.length === 0) return null
    try {
      const seleccion = recuerdos.slice(0, this.config.limites.libro.maxRecuerdosNarracion)
      const respuesta = await this.redactor.redactar({
        persona: persona.nombre,
        etapa,
        recuerdos: seleccion.map((recuerdo) => ({
          titulo: recuerdo.titulo,
          texto: String(recuerdo.atributos['descripcion'] ?? ''),
          detalles: this.detallesPublicables(recuerdo)
        }))
      })
      const partes = [respuesta.introduccion, ...respuesta.parrafos]
        .map((parte) => parte.trim())
        .filter((parte) => parte.length > 0)
      return partes.length > 0 ? partes.join('\n\n') : null
    } catch (error) {
      console.error(
        `[libro] no se pudo redactar el capítulo «${etapa}»: ${
          error instanceof Error ? error.message : 'error desconocido'
        }`
      )
      return null
    }
  }

  async obtener(personaId: string) {
    const persona = await this.repos.personas.obtenerPorId(personaId)
    if (!persona) throw new ErrorNoEncontrado('La persona no existe.')
    const libro = await this.repos.libros.obtenerUltimoPorPersona(personaId)
    if (!libro) throw new ErrorNoEncontrado('Aún no se ha generado ningún libro.')
    const capitulos = await this.repos.capitulos.listarPorPersona(personaId, { limit: this.config.limites.capitulos.max })
    return { persona, libro, capitulos: capitulos.items }
  }

  async exportar(personaId: string, formato: 'html' | 'pdf'): Promise<{
    buffer: Buffer
    mimeType: string
    nombreArchivo: string
  }> {
    const { persona, capitulos } = await this.obtener(personaId)
    const documento = await this.construirDocumento(persona, capitulos)
    const exportador = this.exportadores[formato]
    if (!exportador) throw new ErrorNoEncontrado('Formato de exportación no disponible.')
    const buffer = await exportador.exportar(documento)
    return {
      buffer,
      mimeType: exportador.mimeType(),
      nombreArchivo: exportador.nombreArchivo()
    }
  }

  async construirDocumento(
    persona: Persona,
    capitulos: Capitulo[]
  ): Promise<DocumentoLibro> {
    const documentos: DocumentoCapitulo[] = []
    for (const capitulo of [...capitulos].sort((a, b) => a.numero - b.numero)) {
      const pagina = await this.repos.recuerdos.listar({
        personaId: persona.id,
        capituloId: capitulo.id,
        limit: this.config.limites.capitulos.maxRecuerdosPorCapitulo
      })
      const bloques: BloqueCapitulo[] = []
      if (capitulo.texto) {
        for (const parrafo of capitulo.texto.split(/\n{2,}/)) {
          const limpio = parrafo.trim()
          if (limpio) bloques.push({ tipo: 'parrafo', texto: limpio })
        }
        for (const recuerdo of pagina.items) {
          bloques.push({ tipo: 'titulo', texto: recuerdo.titulo })
          const imagen = await this.bloqueFoto(recuerdo)
          if (imagen) bloques.push(imagen)
          for (const detalle of this.detallesComoBloques(recuerdo)) {
            bloques.push(detalle)
          }
        }
      } else {
        for (const recuerdo of pagina.items) {
          const bloquesRecuerdo = this.bloquesDe(recuerdo)
          const imagen = await this.bloqueFoto(recuerdo)
          if (imagen) bloquesRecuerdo.splice(1, 0, imagen)
          bloques.push(...bloquesRecuerdo)
        }
      }
      documentos.push({ numero: capitulo.numero, titulo: capitulo.titulo, bloques })
    }
    return {
      titulo: `La historia de ${persona.nombre}`,
      persona: persona.nombre,
      generadoEn: new Date().toLocaleDateString('es-ES', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      }),
      capitulos: documentos
    }
  }

  bloquesDe(recuerdo: Recuerdo): BloqueCapitulo[] {
    const tipo = this.config.tipos.tipos.find((t) => t.id === recuerdo.tipo)
    const bloques: BloqueCapitulo[] = [
      { tipo: 'titulo', texto: recuerdo.titulo }
    ]
    const usados = new Set<string>(['titulo'])
    if (tipo) {
      const cuerpo = this.renderPlantilla(tipo.plantillaCapitulo.cuerpo, recuerdo.atributos, usados)
      if (cuerpo.trim()) bloques.push({ tipo: 'parrafo', texto: cuerpo.trim() })
    }
    const propiedades = Object.entries(this.config.esquema.properties)
      .sort((a, b) => (a[1]['x-order'] ?? 50) - (b[1]['x-order'] ?? 50))
    for (const [clave, definicion] of propiedades) {
      if (usados.has(clave)) continue
      if (!(clave in recuerdo.atributos)) continue
      if (definicion['x-tipo'] === 'imagen') continue
      const valor = recuerdo.atributos[clave]
      if (valor === null || valor === undefined || valor === '') continue
      if (Array.isArray(valor) && valor.length === 0) continue
      const etiqueta = definicion['x-label'] ?? clave
      bloques.push({
        tipo: 'detalle',
        etiqueta,
        texto: this.formatearValor(valor)
      })
    }
    return bloques
  }

  private detallesComoBloques(recuerdo: Recuerdo): BloqueCapitulo[] {
    const propiedades = Object.entries(this.config.esquema.properties)
      .sort((a, b) => (a[1]['x-order'] ?? 50) - (b[1]['x-order'] ?? 50))
    const bloques: BloqueCapitulo[] = []
    for (const [clave, definicion] of propiedades) {
      if (clave === 'titulo' || clave === 'descripcion' || clave === 'foto') continue
      if (!(clave in recuerdo.atributos)) continue
      const valor = recuerdo.atributos[clave]
      if (valor === null || valor === undefined || valor === '') continue
      if (Array.isArray(valor) && valor.length === 0) continue
      bloques.push({
        tipo: 'detalle',
        etiqueta: definicion['x-label'] ?? clave,
        texto: this.formatearValor(valor)
      })
    }
    return bloques
  }

  private detallesPublicables(recuerdo: Recuerdo): Record<string, string> {
    const detalles: Record<string, string> = {}
    for (const [clave, definicion] of Object.entries(this.config.esquema.properties)) {
      if (definicion['x-sensible'] || definicion['x-tipo'] === 'imagen') continue
      if (clave === 'titulo' || clave === 'descripcion') continue
      const valor = recuerdo.atributos[clave]
      if (valor === null || valor === undefined || valor === '') continue
      detalles[definicion['x-label'] ?? clave] = this.formatearValor(valor)
    }
    return detalles
  }

  private async bloqueFoto(recuerdo: Recuerdo): Promise<BloqueCapitulo | null> {
    if (!this.fotos) return null
    const ref = recuerdo.atributos['foto']
    if (typeof ref !== 'string' || !ref) return null
    try {
      const datos = await this.fotos.obtener(ref)
      return {
        tipo: 'imagen',
        texto: '',
        imagen: { datos, mime: mimeDeRef(ref) }
      }
    } catch {
      return null
    }
  }

  private renderPlantilla(
    plantilla: string,
    atributos: Record<string, unknown>,
    usados: Set<string>
  ): string {
    return plantilla.replace(/\{\{(\w+)\}\}/g, (_todo, clave: string) => {
      usados.add(clave)
      const valor = atributos[clave]
      if (valor === null || valor === undefined) return ''
      return this.formatearValor(valor)
    })
  }

  private formatearValor(valor: unknown): string {
    if (Array.isArray(valor)) return valor.map((v) => String(v)).join(' · ')
    if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
    return String(valor)
  }
}

function mimeDeRef(ref: string): string {
  const extension = ref.split('.').pop() ?? ''
  if (extension === 'png') return 'image/png'
  if (extension === 'webp') return 'image/webp'
  return 'image/jpeg'
}
