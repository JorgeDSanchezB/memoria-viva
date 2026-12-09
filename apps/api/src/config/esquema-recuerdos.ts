import { z } from 'zod'

export const propiedadEsquemaSchema = z.object({
  type: z.string().optional(),
  'x-label': z.string().optional(),
  'x-order': z.number().optional(),
  'x-sensible': z.boolean().optional(),
  'x-tipo': z.string().optional(),
  enum: z.array(z.string()).optional(),
  format: z.string().optional(),
  maxLength: z.number().optional(),
  minLength: z.number().optional(),
  maxItems: z.number().optional(),
  items: z
    .object({
      type: z.string().optional(),
      minLength: z.number().optional(),
      maxLength: z.number().optional()
    })
    .optional()
})

export const esquemaRecuerdosSchema = z.object({
  $id: z.string().min(1),
  version: z.string().min(1),
  title: z.string().optional(),
  description: z.string().optional(),
  type: z.literal('object'),
  additionalProperties: z.literal(false),
  required: z.array(z.string()),
  properties: z.record(z.string(), propiedadEsquemaSchema)
})

export type EsquemaRecuerdos = z.infer<typeof esquemaRecuerdosSchema>
