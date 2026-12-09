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
    inactividadCierreMs: z.number().int().positive()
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
    maxTamanoBodyJson: z.number().int().positive()
  })
})

export type Limites = z.infer<typeof limitesSchema>
