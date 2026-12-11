import { z } from 'zod'

const etapaSchema = z.object({
  id: z.string().regex(/^[a-z]+$/),
  titulo: z.string().min(2),
  descripcion: z.string().min(2)
})

const preguntaSchema = z.object({
  id: z.string().regex(/^[a-z]+-\d{2}$/),
  etapa: z.string(),
  texto: z.string().min(10).max(300),
  /**
   * Variante para una persona que se identifica como hombre. Solo hace falta
   * cuando el castellano obliga a concordar («eras niña» / «eras niño»). Si no
   * está, se usa `texto`, que debe poder leerse en neutro.
   */
  textoMasculino: z.string().min(10).max(300).optional()
})

export const bancoPreguntasSchema = z
  .object({
    version: z.number().int().positive(),
    idioma: z.literal('es'),
    etapas: z.array(etapaSchema).min(1),
    preguntas: z.array(preguntaSchema).min(40)
  })
  .superRefine((banco, ctx) => {
    const etapas = new Set(banco.etapas.map((e) => e.id))
    const ids = new Set<string>()
    for (const pregunta of banco.preguntas) {
      if (!etapas.has(pregunta.etapa)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['preguntas'],
          message: `La pregunta ${pregunta.id} usa la etapa desconocida "${pregunta.etapa}".`
        })
      }
      if (ids.has(pregunta.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['preguntas'],
          message: `El identificador de pregunta ${pregunta.id} está repetido.`
        })
      }
      ids.add(pregunta.id)
    }
  })

export type BancoPreguntas = z.infer<typeof bancoPreguntasSchema>
export type EtapaVida = z.infer<typeof etapaSchema>
export type PlantillaPregunta = z.infer<typeof preguntaSchema>


/**
 * Devuelve la pregunta escrita para el género de la persona. `null` o
 * `femenino` usan el texto base; `masculino` usa la variante si existe.
 */
export function textoDePregunta(
  pregunta: { texto: string; textoMasculino?: string },
  genero: 'femenino' | 'masculino' | null
): string {
  if (genero === 'masculino' && pregunta.textoMasculino) return pregunta.textoMasculino
  return pregunta.texto
}
