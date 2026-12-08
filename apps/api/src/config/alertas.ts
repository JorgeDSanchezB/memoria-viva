import { z } from 'zod'

export const alertasConfigSchema = z.object({
  version: z.number().int().positive(),
  senalesAngustia: z.array(z.string().min(3)).min(1),
  umbralCoincidencias: z.number().int().positive(),
  mensajeCierre: z.string().min(10)
})

export type AlertasConfig = z.infer<typeof alertasConfigSchema>
