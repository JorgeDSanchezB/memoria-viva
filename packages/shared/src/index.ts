import { z } from 'zod'

/** Contratos compartidos entre API y web. La UI nunca inventa tipos de datos. */

export const valorAtributoSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
  z.null()
])

export const atributosRecuerdoSchema = z.record(z.string(), valorAtributoSchema)

export const estadoRecuerdoSchema = z.enum([
  'borrador',
  'listo',
  'requiere_revision',
  'excluido'
])

export const recuerdoSchema = z.object({
  id: z.string().uuid(),
  personaId: z.string().uuid(),
  sesionId: z.string().uuid().nullable(),
  turnoId: z.string().uuid().nullable(),
  capituloId: z.string().uuid().nullable(),
  tipo: z.string().min(1),
  titulo: z.string().min(1),
  atributos: atributosRecuerdoSchema,
  erroresValidacion: z.array(z.string()),
  esquemaVersion: z.string(),
  estado: estadoRecuerdoSchema,
  sensibilidad: z.enum(['normal', 'intimo']),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
})

export type RecuerdoDTO = z.infer<typeof recuerdoSchema>

export const paginaMetaSchema = z.object({
  siguienteCursor: z.string().nullable(),
  tieneMas: z.boolean()
})

export function esquemaPagina<T extends z.ZodTypeAny>(item: T) {
  return z.object({
    items: z.array(item),
    siguienteCursor: z.string().nullable(),
    tieneMas: z.boolean()
  })
}

export const problemaSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  code: z.string().optional(),
  errors: z
    .array(
      z.object({
        path: z.string(),
        message: z.string()
      })
    )
    .optional()
})

export type ProblemaDTO = z.infer<typeof problemaSchema>

export const turnoSchema = z.object({
  id: z.string().uuid(),
  sesionId: z.string().uuid(),
  rol: z.enum(['usuaria', 'ia']),
  estado: z.enum(['recibido', 'transcribiendo', 'respondido', 'requiere_revision']),
  transcripcion: z.string().nullable(),
  texto: z.string().nullable(),
  intentos: z.number().int(),
  errorCodigo: z.string().nullable(),
  sugerenciaCierre: z.boolean(),
  createdAt: z.string().datetime()
})

export type TurnoDTO = z.infer<typeof turnoSchema>

export const sesionSchema = z.object({
  id: z.string().uuid(),
  personaId: z.string().uuid(),
  estado: z.enum(['activa', 'cerrada']),
  iniciadaEn: z.string().datetime(),
  cerradaEn: z.string().datetime().nullable()
})

export type SesionDTO = z.infer<typeof sesionSchema>

export const consentimientoSchema = z.object({
  id: z.string().uuid(),
  personaId: z.string().uuid(),
  version: z.number().int().positive(),
  alcance: z.object({
    conversacionIA: z.boolean(),
    audioAlmacenado: z.boolean(),
    exportacionFamiliar: z.boolean()
  }),
  estado: z.enum(['activo', 'revocado']),
  otorgadoEn: z.string().datetime(),
  otorgadoPor: z.string().nullable(),
  revocadoEn: z.string().datetime().nullable(),
  revocadoPor: z.string().nullable(),
  motivoRevocacion: z.string().nullable()
})

export type ConsentimientoDTO = z.infer<typeof consentimientoSchema>

export const generoPersonaSchema = z.enum(['femenino', 'masculino'])

export const personaSchema = z.object({
  id: z.string().uuid(),
  nombre: z.string(),
  genero: generoPersonaSchema.nullable(),
  fechaNacimiento: z.string().datetime().nullable(),
  createdAt: z.string().datetime()
})

export type PersonaDTO = z.infer<typeof personaSchema>

export const alertaBienestarSchema = z.object({
  id: z.string().uuid(),
  personaId: z.string().uuid(),
  sesionId: z.string().uuid().nullable(),
  turnoId: z.string().uuid().nullable(),
  nivel: z.enum(['cuidado', 'urgente']),
  tipo: z.string(),
  mensaje: z.string(),
  resueltaEn: z.string().datetime().nullable(),
  createdAt: z.string().datetime()
})

export type AlertaBienestarDTO = z.infer<typeof alertaBienestarSchema>

export const propiedadEsquemaSchema = z.object({
  type: z.string().optional(),
  'x-label': z.string().optional(),
  'x-order': z.number().optional(),
  'x-sensible': z.boolean().optional(),
  'x-tipo': z.string().optional(),
  enum: z.array(z.string()).optional(),
  items: z.object({ type: z.string().optional() }).optional()
})

export const esquemaRecuerdosSchema = z.object({
  $id: z.string(),
  version: z.string(),
  required: z.array(z.string()),
  properties: z.record(z.string(), propiedadEsquemaSchema)
})

export type EsquemaRecuerdosDTO = z.infer<typeof esquemaRecuerdosSchema>

export const tipoRecuerdoSchema = z.object({
  id: z.string(),
  etiqueta: z.string(),
  descripcion: z.string(),
  camposObligatorios: z.array(z.string()),
  camposOpcionales: z.array(z.string())
})

export type TipoRecuerdoDTO = z.infer<typeof tipoRecuerdoSchema>

export const limiteUiSchema = z.object({
  maxDuracionSesionMs: z.number().int().positive(),
  maxTurnos: z.number().int().positive(),
  maxBytesAudio: z.number().int().positive(),
  maxDuracionTurnoMs: z.number().int().positive()
})

export const configuracionPublicaSchema = z.object({
  persona: z.object({ id: z.string().uuid(), nombre: z.string() }),
  esquema: esquemaRecuerdosSchema,
  tipos: z.array(tipoRecuerdoSchema),
  limites: limiteUiSchema,
  etapas: z.array(z.object({ id: z.string(), titulo: z.string() })),
  demo: z.boolean(),
  etapaInicial: z.string()
})

export type ConfiguracionPublicaDTO = z.infer<typeof configuracionPublicaSchema>

export const capituloSchema = z.object({
  id: z.string().uuid(),
  personaId: z.string().uuid(),
  numero: z.number().int().positive(),
  titulo: z.string(),
  texto: z.string().nullable(),
  estado: z.string(),
  createdAt: z.string().datetime()
})

export type CapituloDTO = z.infer<typeof capituloSchema>

export const libroSchema = z.object({
  id: z.string().uuid(),
  personaId: z.string().uuid(),
  titulo: z.string(),
  estado: z.enum(['borrador', 'generando', 'listo', 'error']),
  version: z.number().int().positive(),
  capitulos: z
    .array(
      z.object({
        id: z.string().uuid(),
        numero: z.number().int(),
        titulo: z.string(),
        estado: z.string()
      })
    )
    .optional(),
  generadoEn: z.string().datetime().nullable()
})

export type LibroDTO = z.infer<typeof libroSchema>
