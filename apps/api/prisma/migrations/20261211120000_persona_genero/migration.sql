-- Género gramatical de la persona acompañada. Solo se usa para concordar las
-- preguntas en castellano; NULL significa que no consta y se usa trato neutro.

ALTER TABLE "personas" ADD COLUMN IF NOT EXISTS "genero" TEXT;
