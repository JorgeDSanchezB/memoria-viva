-- Capítulo narrado: texto redactado del capítulo.
-- Nullable: los libros ya generados siguen siendo válidos y se exportan con
-- los recuerdos tal cual hasta que se vuelvan a generar.
ALTER TABLE "capitulos" ADD COLUMN "texto" TEXT;
