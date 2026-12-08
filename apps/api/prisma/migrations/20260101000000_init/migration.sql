-- Memoria Viva: migración inicial.
-- Índices GIN para atributos JSONB y búsqueda trigram en español.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "EstadoRecuerdo" AS ENUM ('borrador', 'listo', 'requiere_revision', 'excluido');

-- CreateEnum
CREATE TYPE "EstadoSesion" AS ENUM ('activa', 'cerrada');

-- CreateEnum
CREATE TYPE "EstadoTurno" AS ENUM ('recibido', 'transcribiendo', 'respondido', 'requiere_revision');

-- CreateEnum
CREATE TYPE "RolTurno" AS ENUM ('usuaria', 'ia');

-- CreateEnum
CREATE TYPE "EstadoConsentimiento" AS ENUM ('activo', 'revocado');

-- CreateEnum
CREATE TYPE "EstadoLibro" AS ENUM ('borrador', 'generando', 'listo', 'error');

-- CreateEnum
CREATE TYPE "EstadoCapitulo" AS ENUM ('borrador', 'listo');

-- CreateEnum
CREATE TYPE "NivelAlerta" AS ENUM ('cuidado', 'urgente');

-- CreateEnum
CREATE TYPE "Sensibilidad" AS ENUM ('normal', 'intimo');

-- CreateEnum
CREATE TYPE "RolFamiliar" AS ENUM ('admin', 'editor');

-- CreateTable
CREATE TABLE "personas" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "fecha_nacimiento" TIMESTAMP(3),
    "biografia" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "personas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "familiares" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "rol" "RolFamiliar" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "familiares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consentimientos" (
    "id" UUID NOT NULL,
    "persona_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "alcance" JSONB NOT NULL,
    "estado" "EstadoConsentimiento" NOT NULL,
    "otorgado_en" TIMESTAMP(3) NOT NULL,
    "otorgado_por" TEXT,
    "revocado_en" TIMESTAMP(3),
    "revocado_por" TEXT,
    "motivo_revocacion" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consentimientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones_entrevista" (
    "id" UUID NOT NULL,
    "persona_id" UUID NOT NULL,
    "token_dispositivo_id" UUID,
    "estado" "EstadoSesion" NOT NULL,
    "iniciada_en" TIMESTAMP(3) NOT NULL,
    "ultima_actividad_en" TIMESTAMP(3) NOT NULL,
    "cerrada_en" TIMESTAMP(3),
    "cierre_sugerido" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesiones_entrevista_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "turnos" (
    "id" UUID NOT NULL,
    "sesion_id" UUID NOT NULL,
    "rol" "RolTurno" NOT NULL,
    "estado" "EstadoTurno" NOT NULL,
    "audio_ref" TEXT,
    "audio_sha256" TEXT,
    "transcripcion" TEXT,
    "texto" TEXT,
    "confianza" DOUBLE PRECISION,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "error_codigo" TEXT,
    "procesado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "turnos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recuerdos" (
    "id" UUID NOT NULL,
    "persona_id" UUID NOT NULL,
    "sesion_id" UUID,
    "turno_id" UUID,
    "capitulo_id" UUID,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "atributos" JSONB NOT NULL,
    "errores_validacion" JSONB NOT NULL,
    "esquema_version" TEXT NOT NULL,
    "estado" "EstadoRecuerdo" NOT NULL,
    "sensibilidad" "Sensibilidad" NOT NULL,
    "validado_por" TEXT,
    "validado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "recuerdos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "capitulos" (
    "id" UUID NOT NULL,
    "persona_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "estado" "EstadoCapitulo" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "capitulos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "libros" (
    "id" UUID NOT NULL,
    "persona_id" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "estado" "EstadoLibro" NOT NULL,
    "version" INTEGER NOT NULL,
    "generado_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "libros_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alertas_bienestar" (
    "id" UUID NOT NULL,
    "persona_id" UUID NOT NULL,
    "sesion_id" UUID,
    "turno_id" UUID,
    "nivel" "NivelAlerta" NOT NULL,
    "tipo" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "resuelta_en" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alertas_bienestar_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tokens_dispositivo" (
    "id" UUID NOT NULL,
    "persona_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "ultimo_uso_en" TIMESTAMP(3),
    "revocado_en" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tokens_dispositivo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_FamiliaresPersona" (
    "A" UUID NOT NULL,
    "B" UUID NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "familiares_email_key" ON "familiares"("email");

-- CreateIndex
CREATE INDEX "consentimientos_persona_id_estado_otorgado_en_idx" ON "consentimientos"("persona_id", "estado", "otorgado_en");

-- CreateIndex
CREATE INDEX "sesiones_entrevista_persona_id_estado_iniciada_en_idx" ON "sesiones_entrevista"("persona_id", "estado", "iniciada_en");

-- CreateIndex
CREATE INDEX "turnos_sesion_id_created_at_idx" ON "turnos"("sesion_id", "created_at");

-- CreateIndex
CREATE INDEX "recuerdos_persona_id_created_at_id_idx" ON "recuerdos"("persona_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "recuerdos_persona_id_estado_idx" ON "recuerdos"("persona_id", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "capitulos_persona_id_numero_key" ON "capitulos"("persona_id", "numero");

-- CreateIndex
CREATE INDEX "libros_persona_id_created_at_idx" ON "libros"("persona_id", "created_at");

-- CreateIndex
CREATE INDEX "alertas_bienestar_persona_id_resuelta_en_idx" ON "alertas_bienestar"("persona_id", "resuelta_en");

-- CreateIndex
CREATE UNIQUE INDEX "tokens_dispositivo_token_hash_key" ON "tokens_dispositivo"("token_hash");

-- CreateIndex
CREATE INDEX "tokens_dispositivo_persona_id_revocado_en_idx" ON "tokens_dispositivo"("persona_id", "revocado_en");

-- CreateIndex
CREATE UNIQUE INDEX "_FamiliaresPersona_AB_unique" ON "_FamiliaresPersona"("A", "B");

-- CreateIndex
CREATE INDEX "_FamiliaresPersona_B_index" ON "_FamiliaresPersona"("B");

-- AddForeignKey
ALTER TABLE "consentimientos" ADD CONSTRAINT "consentimientos_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones_entrevista" ADD CONSTRAINT "sesiones_entrevista_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones_entrevista" ADD CONSTRAINT "sesiones_entrevista_token_dispositivo_id_fkey" FOREIGN KEY ("token_dispositivo_id") REFERENCES "tokens_dispositivo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "turnos" ADD CONSTRAINT "turnos_sesion_id_fkey" FOREIGN KEY ("sesion_id") REFERENCES "sesiones_entrevista"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recuerdos" ADD CONSTRAINT "recuerdos_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recuerdos" ADD CONSTRAINT "recuerdos_capitulo_id_fkey" FOREIGN KEY ("capitulo_id") REFERENCES "capitulos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "capitulos" ADD CONSTRAINT "capitulos_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "libros" ADD CONSTRAINT "libros_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alertas_bienestar" ADD CONSTRAINT "alertas_bienestar_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tokens_dispositivo" ADD CONSTRAINT "tokens_dispositivo_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_FamiliaresPersona" ADD CONSTRAINT "_FamiliaresPersona_A_fkey" FOREIGN KEY ("A") REFERENCES "familiares"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_FamiliaresPersona" ADD CONSTRAINT "_FamiliaresPersona_B_fkey" FOREIGN KEY ("B") REFERENCES "personas"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Índices para atributos extensibles y búsqueda de texto en español.
CREATE INDEX "recuerdos_atributos_gin_idx" ON "recuerdos" USING GIN ("atributos");
CREATE INDEX "recuerdos_titulo_trgm_idx" ON "recuerdos" USING GIN ("titulo" gin_trgm_ops);
CREATE INDEX "turnos_transcripcion_trgm_idx" ON "turnos" USING GIN ("transcripcion" gin_trgm_ops);
