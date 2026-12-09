import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AlmacenFotos, FotoGuardada } from '../../ports/almacenamiento-fotos.js'

const EXTENSIONES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp'
}

const MIMES_POR_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
}

/**
 * Almacén local: una carpeta por persona, de modo que la autorización se
 * resuelve con la propia ruta sin necesidad de una tabla intermedia.
 * La referencia es `<personaId>/<uuid>.<ext>`.
 */
export class AlmacenFotosLocal implements AlmacenFotos {
  constructor(private readonly directorio: string) {}

  async guardar(personaId: string, bytes: Buffer, mime: string): Promise<FotoGuardada> {
    const extension = EXTENSIONES[mime]
    if (!extension) throw new Error('Formato de imagen no permitido.')
    const carpeta = join(this.directorio, personaId)
    await mkdir(carpeta, { recursive: true })
    const archivo = `${randomUUID()}.${extension}`
    await writeFile(join(carpeta, archivo), bytes)
    return {
      ref: `${personaId}/${archivo}`,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      bytes: bytes.length,
      mime
    }
  }

  async obtener(ref: string): Promise<Buffer> {
    const { personaId, archivo } = descomponer(ref)
    return readFile(join(this.directorio, personaId, archivo))
  }

  async borrar(ref: string): Promise<void> {
    try {
      const { personaId, archivo } = descomponer(ref)
      await unlink(join(this.directorio, personaId, archivo))
    } catch {
      // Borrar una foto que ya no está no es un error.
    }
  }

  url(ref: string): string {
    const { personaId, archivo } = descomponer(ref)
    return `/api/v1/fotos/${encodeURIComponent(personaId)}/${encodeURIComponent(archivo)}`
  }
}

export function mimeDeRef(ref: string): string {
  const archivo = ref.split('/').pop() ?? ''
  const extension = archivo.split('.').pop() ?? ''
  return MIMES_POR_EXTENSION[extension] ?? 'application/octet-stream'
}

function descomponer(ref: string): { personaId: string; archivo: string } {
  const partes = ref.split('/')
  if (partes.length !== 2) throw new Error('Referencia de foto inválida.')
  const [personaId, archivo] = partes
  if (!/^[A-Za-z0-9-]{8,64}$/.test(personaId)) throw new Error('Referencia de foto inválida.')
  if (!/^[A-Za-z0-9-]{8,64}\.(jpg|png|webp)$/.test(archivo)) {
    throw new Error('Referencia de foto inválida.')
  }
  return { personaId, archivo }
}
