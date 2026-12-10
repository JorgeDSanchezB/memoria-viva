import { z } from 'zod'

export const limitesSchema = z.object({
  version: z.number().int().positive(),
  audio: z.object({
    maxBytes: z.number().int().positive(),
    maxDuracionMs: z.number().int().positive(),
    mimePermitidos: z.array(z.string()).min(1)
  }),
  sesion: z.object({
    maxDuracionMs: z.number().int().positive(),
    maxTurnos: z.number().int().positive(),
    inactividadCierreMs: z.number().int().positive(),
    maxTurnosPorDia: z.number().int().min(0)
  }),
  fotos: z.object({
    maxBytes: z.number().int().positive(),
    mimePermitidos: z.array(z.string()).min(1)
  }),
  retencion: z.object({
    audioDias: z.number().int().min(0),
    lote: z.number().int().positive()
  }),
  paginacion: z.object({
    limitPorDefecto: z.number().int().positive(),
    limitMaximo: z.number().int().positive()
  }),
  recuerdos: z.object({
    maxAtributos: z.number().int().positive(),
    maxProfundidadJson: z.number().int().positive(),
    maxLongitudTexto: z.number().int().positive(),
    maxTamanoAtributosBytes: z.number().int().positive(),
    maxEtiquetas: z.number().int().positive(),
    maxCarpetasPorCapitulo: z.number().int().positive()
  }),
  capitulos: z.object({
    max: z.number().int().positive(),
    maxRecuerdosPorCapitulo: z.number().int().positive()
  }),
  libro: z.object({
    maxRecuerdosNarracion: z.number().int().positive(),
    maxTokensNarracion: z.number().int().positive()
  }),
  ia: z.object({
    timeoutMs: z.number().int().positive(),
    maxReintentos: z.number().int().positive(),
    backoffInicialMs: z.number().int().positive(),
    backoffMultiplicador: z.number().positive(),
    backoffMaxMs: z.number().int().positive(),
    maxTokensRespuesta: z.number().int().positive(),
    contextoTurnos: z.number().int().positive(),
    maxEntradasHistorial: z.number().int().positive()
  }),
  stt: z.object({
    confianzaMinima: z.number().min(0).max(1),
    maxDuracionBloqueMs: z.number().int().positive()
  }),
  tts: z.object({
    voz: z.string().min(1),
    rate: z.number().positive(),
    pitch: z.number().positive()
  }),
  seguridad: z.object({
    rateLimitGeneralPerMin: z.number().int().positive(),
    rateLimitTurnosPerMin: z.number().int().positive(),
    rateLimitLoginPerMin: z.number().int().positive(),
    rateLimitRegistroPerMin: z.number().int().positive(),
    rateLimitSubidasPerMin: z.number().int().positive(),
    maxTamanoBodyJson: z.number().int().positive(),
    holguraMultipartBytes: z.number().int().min(0),
    loginIntentosFallidos: z.number().int().min(0),
    loginBloqueoMs: z.number().int().min(0),
    loginVentanaMs: z.number().int().min(0),
    enlaceDispositivoDias: z.number().int().min(0),
    origenesPermitidos: z.array(z.string().url()),
    /**
     * Cookies de sesión. `HttpOnly` y `SameSite=Strict` van fijos en el código:
     * son la razón de ser de la cookie, no una preferencia del despliegue.
     */
    sesion: z.object({
      cookie: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
      cookieDispositivo: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
      sameSite: z.enum(['strict', 'lax'])
    }),
    cabeceras: z.object({
      hstsMaxAgeSegundos: z.number().int().min(0),
      referrerPolicy: z.enum([
        'no-referrer',
        'no-referrer-when-downgrade',
        'same-origin',
        'origin',
        'strict-origin',
        'origin-when-cross-origin',
        'strict-origin-when-cross-origin',
        'unsafe-url'
      ]),
      permissionsPolicy: z.record(z.string(), z.array(z.string())),
      contentSecurityPolicy: z.array(z.string().min(1)).min(1)
    })
  })
})

export type Limites = z.infer<typeof limitesSchema>
