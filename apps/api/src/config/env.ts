import { z } from 'zod'

const opcionalNoVacio = z.preprocess(
  (valor) => (valor === '' ? undefined : valor),
  z.string().min(1).optional()
)

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3001),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    CONFIG_DIR: z.string().min(1).default('config'),
    ESQUEMA_RECUERDOS_PATH: opcionalNoVacio,

    IA_MODE: z.enum(['demo', 'real']).default('demo'),
    IA_PROVIDER: z.enum(['fake', 'deepseek', 'tokenharbor', 'segundo']).default('fake'),
    DEEPSEEK_API_KEY: opcionalNoVacio,
    DEEPSEEK_MODEL: z.string().min(1).default('deepseek-chat'),
    DEEPSEEK_BASE_URL: z.string().url().default('https://api.deepseek.com'),
    TOKENHARBOR_API_KEY: opcionalNoVacio,
    TOKENHARBOR_MODEL: z.string().min(1).default('deepseek-v4.1-flash:free'),
    TOKENHARBOR_BASE_URL: z.string().url().default('https://tokenharbor.ai/v1'),
    SEGUNDO_PROVEEDOR_API_KEY: opcionalNoVacio,
    SEGUNDO_PROVEEDOR_BASE_URL: z.string().url().optional(),

    DATABASE_URL: opcionalNoVacio,
    REDIS_URL: opcionalNoVacio,
    REPO_MODE: z.enum(['prisma', 'memoria']).default('prisma'),
    QUEUE_MODE: z.enum(['bullmq', 'memoria']).default('bullmq'),
    /** Contadores de abuso: en memoria (un proceso) o compartidos en Redis. */
    CONTADORES_MODE: z.enum(['memoria', 'redis']).default('memoria'),

    AUDIO_STORAGE: z.enum(['local', 's3']).default('local'),
    AUDIO_LOCAL_DIR: z.string().min(1).default('./tmp/audio'),
    FOTOS_LOCAL_DIR: z.string().min(1).default('./tmp/fotos'),
    S3_ENDPOINT: z.preprocess((v) => (v === '' ? undefined : v), z.string().url().optional()),
    S3_REGION: z.string().min(1).default('us-east-1'),
    S3_BUCKET: z.string().min(1).default('memoria-viva-audio'),
    S3_ACCESS_KEY: opcionalNoVacio,
    S3_SECRET_KEY: opcionalNoVacio,

    STT_MODE: z.enum(['demo', 'webspeech', 'whisper']).default('demo'),
    WHISPER_URL: z.preprocess((v) => (v === '' ? undefined : v), z.string().url().optional()),
    TTS_MODE: z.enum(['webspeech', 'piper']).default('webspeech'),
    PIPER_URL: z.preprocess((v) => (v === '' ? undefined : v), z.string().url().optional()),

    JWT_SECRET: z.string().min(16),
    JWT_TTL_HOURS: z.coerce.number().int().positive().default(12),
    /**
     * Token para el alta de la primera familia. Con la API expuesta antes del
     * primer arranque, sin él cualquiera podría reclamar la cuenta. Es
     * obligatorio en producción.
     */
    REGISTRO_TOKEN: z.preprocess(
      (valor) => (valor === '' ? undefined : valor),
      z.string().min(16).optional()
    ),
    /**
     * `Secure` en las cookies de sesión. Por defecto va activo en producción.
     * Un despliegue de desarrollo servido por HTTP lo pone a `false`.
     */
    COOKIE_SECURE: z.enum(['true', 'false']).optional(),
    ALERTAS_NOTIFICACION: z.enum(['log', 'webhook', 'ninguno']).default('log'),
    ALERTAS_WEBHOOK_URL: z.preprocess((v) => (v === '' ? undefined : v), z.string().url().optional()),
    ALERTAS_WEBHOOK_TOKEN: opcionalNoVacio,
    ADMIN_DEMO_EMAIL: z.string().email().default('familia@memoriaviva.local'),
    ADMIN_DEMO_PASSWORD: z.string().min(8).default('familiar-demo-2026'),
    DEVICE_DEMO_TOKEN: z.string().min(16).default('demo-dispositivo-madre-2026'),
    DEMO_SEED_RECUERDOS: z.coerce.number().int().min(0).max(5000).default(60)
  })
  .superRefine((env, ctx) => {
    if (env.IA_MODE === 'real' && env.IA_PROVIDER === 'deepseek' && !env.DEEPSEEK_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DEEPSEEK_API_KEY'],
        message: 'IA_MODE=real con IA_PROVIDER=deepseek exige DEEPSEEK_API_KEY.'
      })
    }
    if (env.IA_MODE === 'real' && env.IA_PROVIDER === 'tokenharbor' && !env.TOKENHARBOR_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['TOKENHARBOR_API_KEY'],
        message: 'IA_MODE=real con IA_PROVIDER=tokenharbor exige TOKENHARBOR_API_KEY.'
      })
    }
    if (env.IA_MODE === 'real' && env.IA_PROVIDER === 'segundo' && !env.SEGUNDO_PROVEEDOR_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SEGUNDO_PROVEEDOR_API_KEY'],
        message: 'IA_MODE=real con IA_PROVIDER=segundo exige SEGUNDO_PROVEEDOR_API_KEY.'
      })
    }
    if (env.REPO_MODE === 'prisma' && !env.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'REPO_MODE=prisma exige DATABASE_URL.'
      })
    }
    if (env.QUEUE_MODE === 'bullmq' && !env.REDIS_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['REDIS_URL'],
        message: 'QUEUE_MODE=bullmq exige REDIS_URL.'
      })
    }
    if (env.CONTADORES_MODE === 'redis' && !env.REDIS_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['REDIS_URL'],
        message: 'CONTADORES_MODE=redis exige REDIS_URL.'
      })
    }
    if (env.AUDIO_STORAGE === 's3' && (!env.S3_ENDPOINT || !env.S3_ACCESS_KEY || !env.S3_SECRET_KEY)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['S3_ENDPOINT'],
        message: 'AUDIO_STORAGE=s3 exige S3_ENDPOINT, S3_ACCESS_KEY y S3_SECRET_KEY.'
      })
    }
    if (env.STT_MODE === 'whisper' && !env.WHISPER_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['WHISPER_URL'],
        message: 'STT_MODE=whisper exige WHISPER_URL.'
      })
    }
    if (env.TTS_MODE === 'piper' && !env.PIPER_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PIPER_URL'],
        message: 'TTS_MODE=piper exige PIPER_URL.'
      })
    }
    if (env.ALERTAS_NOTIFICACION === 'webhook' && !env.ALERTAS_WEBHOOK_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ALERTAS_WEBHOOK_URL'],
        message: 'ALERTAS_NOTIFICACION=webhook exige ALERTAS_WEBHOOK_URL.'
      })
    }
    // En producción no se arranca con las credenciales de demostración: son
    // públicas (están en el README) y abrirían el panel y los dispositivos.
    if (env.NODE_ENV === 'production') {
      if (env.ADMIN_DEMO_PASSWORD === 'familiar-demo-2026') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['ADMIN_DEMO_PASSWORD'],
          message: 'En producción hay que cambiar la contraseña de demostración.'
        })
      }
      if (env.DEVICE_DEMO_TOKEN === 'demo-dispositivo-madre-2026') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DEVICE_DEMO_TOKEN'],
          message: 'En producción hay que cambiar el token de dispositivo de demostración.'
        })
      }
      if (env.JWT_SECRET.startsWith('cambia-esto')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'En producción JWT_SECRET no puede ser el valor de ejemplo.'
        })
      }
      if (!env.REGISTRO_TOKEN) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['REGISTRO_TOKEN'],
          message:
            'En producción hay que fijar REGISTRO_TOKEN para que nadie reclame la cuenta antes que la familia.'
        })
      }
      if (env.IA_MODE === 'demo') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['IA_MODE'],
          message: 'En producción la IA no puede estar en modo demo.'
        })
      }
    }
  })

export type Env = z.infer<typeof envSchema>

/**
 * ¿La cookie de sesión lleva `Secure`? En producción sí, salvo que se apague a
 * propósito; en desarrollo y pruebas no, para que funcione por HTTP.
 */
export function cookieSegura(env: Pick<Env, 'COOKIE_SECURE' | 'NODE_ENV'>): boolean {
  if (env.COOKIE_SECURE !== undefined) return env.COOKIE_SECURE === 'true'
  return env.NODE_ENV === 'production'
}

export function cargarEnv(fuente: Record<string, string | undefined> = process.env): Env {
  const resultado = envSchema.safeParse(fuente)
  if (!resultado.success) {
    const detalles = resultado.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('\n - ')
    throw new Error(`Configuración de entorno inválida:\n - ${detalles}`)
  }
  return resultado.data
}
