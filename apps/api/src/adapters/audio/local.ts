import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AlmacenAudio, AudioGuardado } from '../../ports/almacenamiento-audio.js'

export class AlmacenAudioLocal implements AlmacenAudio {
  constructor(private readonly directorio: string) {}

  async guardar(bytes: Buffer, mime: string): Promise<AudioGuardado> {
    await mkdir(this.directorio, { recursive: true })
    const extension = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm'
    const ref = `${randomUUID()}.${extension}`
    await writeFile(join(this.directorio, ref), bytes)
    return {
      ref,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      bytes: bytes.length
    }
  }

  async obtener(ref: string): Promise<Buffer> {
    if (ref.includes('/') || ref.includes('..')) {
      throw new Error('Referencia de audio inválida.')
    }
    return readFile(join(this.directorio, ref))
  }

  async borrar(ref: string): Promise<void> {
    if (ref.includes('/') || ref.includes('..')) return
    await unlink(join(this.directorio, ref)).catch(() => undefined)
  }

  url(ref: string): string {
    return `/api/v1/audio/${encodeURIComponent(ref)}`
  }
}
