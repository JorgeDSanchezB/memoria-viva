import { z } from 'zod'

export const tipoRecuerdoConfigSchema = z.object({
  id: z.string().regex(/^[a-z]+$/),
  etiqueta: z.string().min(2),
  descripcion: z.string().min(2),
  camposObligatorios: z.array(z.string()).min(1),
  camposOpcionales: z.array(z.string()),
  plantillaCapitulo: z.object({
    titulo: z.string().min(1),
    cuerpo: z.string().min(1)
  })
})

export const tiposRecuerdoSchema = z.object({
  version: z.number().int().positive(),
  tipos: z.array(tipoRecuerdoConfigSchema).min(1)
})

export type TipoRecuerdoConfig = z.infer<typeof tipoRecuerdoConfigSchema>
export type TiposRecuerdoConfig = z.infer<typeof tiposRecuerdoSchema>
