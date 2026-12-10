-- Registro de auditoria: que familiar exporto, borro o cambio que, y cuando.
-- Sin clave foranea a personas: el rastro debe sobrevivir al borrado de la
-- persona a la que se refiere (si no, quien borra borraria su propia prueba).
CREATE TABLE "registros_auditoria" (
    "id" UUID NOT NULL,
    "familiar_id" UUID,
    "familiar_email" TEXT,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidad_id" TEXT,
    "persona_id" UUID,
    "detalle" JSONB,
    "ip" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registros_auditoria_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "registros_auditoria_created_at_id_idx"
    ON "registros_auditoria"("created_at", "id");

CREATE INDEX "registros_auditoria_persona_id_created_at_idx"
    ON "registros_auditoria"("persona_id", "created_at");
