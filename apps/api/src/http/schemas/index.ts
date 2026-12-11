import { z } from 'zod'

export const paginacionQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).optional(),
  cursor: z.string().min(1).optional(),
  estado: z.enum(['borrador', 'listo', 'requiere_revision', 'excluido']).optional(),
  tipo: z.string().min(1).optional()
})

export const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200)
})

export const registroSchema = z.object({
  nombre: z.string().trim().min(2).max(80),
  email: z.string().email().max(200),
  password: z.string().min(10).max(200)
})

export const cambioPasswordSchema = z.object({
  passwordActual: z.string().min(8).max(200),
  passwordNueva: z.string().min(10).max(200)
})

/** Alta de otro familiar con acceso al panel. */
export const familiarCrearSchema = z.object({
  nombre: z.string().trim().min(2).max(80),
  email: z.string().email().max(200),
  rol: z.enum(['admin', 'editor', 'lector'])
})

export const alcanceSchema = z.object({
  conversacionIA: z.boolean(),
  audioAlmacenado: z.boolean(),
  exportacionFamiliar: z.boolean()
})

export const consentimientoSchema = z.object({
  alcance: alcanceSchema
})

export const revocarSchema = z.object({
  motivo: z.string().max(500).optional()
})

export const generoSchema = z.enum(['femenino', 'masculino'])

export const personaCrearSchema = z.object({
  nombre: z.string().trim().min(2).max(120),
  genero: generoSchema.nullable().optional(),
  fechaNacimiento: z.string().datetime().optional(),
  biografia: z.string().max(2000).optional()
})

export const personaActualizarSchema = personaCrearSchema.partial()

export const recuerdoCrearSchema = z.object({
  tipo: z.string().min(1).max(40),
  atributos: z.record(z.string(), z.unknown())
})

export const recuerdoActualizarSchema = z
  .object({
    tipo: z.string().min(1).max(40).optional(),
    atributos: z.record(z.string(), z.unknown()).optional()
  })
  .refine((v) => v.tipo !== undefined || v.atributos !== undefined, {
    message: 'Debes enviar tipo o atributos.'
  })

export const turnoEntradaSchema = z
  .object({
    audioBase64: z.string().min(1).optional(),
    mime: z.string().min(3).max(100).optional(),
    duracionMs: z.number().int().positive().optional(),
    texto: z.string().max(4000).optional()
  })
  .refine((v) => v.audioBase64 || (v.texto && v.texto.trim().length > 0), {
    message: 'Debes enviar audio o texto.'
  })

export const dispositivoCrearSchema = z.object({
  nombre: z.string().trim().min(2).max(80)
})

export const borrarPersonaSchema = z.object({
  confirmacion: z.string().min(1).max(200)
})

export const formatoExportacionSchema = z.enum(['html', 'pdf'])

export const alertaResolverSchema = z.object({})

export type PaginacionQuery = z.infer<typeof paginacionQuerySchema>
export type LoginEntrada = z.infer<typeof loginSchema>
export type PersonaCrearEntrada = z.infer<typeof personaCrearSchema>
export type RecuerdoCrearEntrada = z.infer<typeof recuerdoCrearSchema>
export type RecuerdoActualizarEntrada = z.infer<typeof recuerdoActualizarSchema>
export type TurnoEntrada = z.infer<typeof turnoEntradaSchema>
