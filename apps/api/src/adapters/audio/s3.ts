import { createHash, randomUUID } from 'node:crypto'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3'
import type { AlmacenAudio, AudioGuardado } from '../../ports/almacenamiento-audio.js'

export interface OpcionesS3 {
  endpoint: string
  region: string
  bucket: string
  accessKey: string
  secretKey: string
}

/** Almacenamiento compatible con S3 (MinIO en local). */
export class AlmacenAudioS3 implements AlmacenAudio {
  private readonly cliente: S3Client

  constructor(private readonly opciones: OpcionesS3) {
    this.cliente = new S3Client({
      endpoint: opciones.endpoint,
      region: opciones.region,
      forcePathStyle: true,
      credentials: {
        accessKeyId: opciones.accessKey,
        secretAccessKey: opciones.secretKey
      }
    })
  }

  async guardar(bytes: Buffer, mime: string): Promise<AudioGuardado> {
    const extension = mime.includes('ogg') ? 'ogg' : mime.includes('mp4') ? 'm4a' : 'webm'
    const ref = `${randomUUID()}.${extension}`
    await this.cliente.send(
      new PutObjectCommand({
        Bucket: this.opciones.bucket,
        Key: ref,
        Body: bytes,
        ContentType: mime
      })
    )
    return {
      ref,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      bytes: bytes.length
    }
  }

  async obtener(ref: string): Promise<Buffer> {
    const resultado = await this.cliente.send(
      new GetObjectCommand({ Bucket: this.opciones.bucket, Key: ref })
    )
    return Buffer.from(await resultado.Body!.transformToByteArray())
  }

  async borrar(ref: string): Promise<void> {
    await this.cliente.send(
      new DeleteObjectCommand({ Bucket: this.opciones.bucket, Key: ref })
    )
  }

  url(ref: string): string {
    return `${this.opciones.endpoint.replace(/\/$/, '')}/${this.opciones.bucket}/${ref}`
  }
}
