import { randomUUID } from 'node:crypto'
import type { Repositorios } from '../ports/repositorios.js'
import type { Configuracion } from '../config/index.js'
import type { ExportadorLibro, DocumentoLibro, DocumentoCapitulo, BloqueCapitulo } from '../ports/exportador-libro.js'
import type { Recuerdo, Capitulo, Persona } from '../domain/types.js'
import { ErrorNoEncontrado } from '../domain/errors.js'

export type { DocumentoLibro }

export class ServicioLibro {
  constructor(
    private readonly repos: Repositorios,
    private readonly config: Configuracion,
    private readonly exportadores: Record<'html' | 'pdf', ExportadorLibro>
  ) {}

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
        estado: 'listo',
        createdAt: new Date(),
        updatedAt: new Date()
      }
      await this.repos.capitulos.crear(capitulo)
      const seleccion = grupo.slice(0, this.config.limites.capitulos.maxRecuerdosPorCapitulo)
      for (const recuerdo of seleccion) {
        await this.repos.recuerdos.actualizar(recuerdo.id, { capituloId: capitulo.id })
      }
    }

    const actualizado = await this.repos.libros.actualizar(libro.id, {
      estado: 'listo',
      generadoEn: new Date()
    })
    if (!actualizado) throw new ErrorNoEncontrado('El libro no existe.')
    return { libroId: libro.id, capitulos: numero }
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
      for (const recuerdo of pagina.items) {
        bloques.push(...this.bloquesDe(recuerdo))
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
