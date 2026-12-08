-- Reversión manual de la migración inicial.
-- Prisma Migrate no genera down migrations; este script se conserva para
-- poder volver atrás en un entorno controlado.
-- ADVERTENCIA: borra todos los datos de Memoria Viva.

DROP TABLE IF EXISTS "_FamiliarToPersona" CASCADE;
DROP TABLE IF EXISTS "alertas_bienestar" CASCADE;
DROP TABLE IF EXISTS "libros" CASCADE;
DROP TABLE IF EXISTS "capitulos" CASCADE;
DROP TABLE IF EXISTS "recuerdos" CASCADE;
DROP TABLE IF EXISTS "turnos" CASCADE;
DROP TABLE IF EXISTS "sesiones_entrevista" CASCADE;
DROP TABLE IF EXISTS "consentimientos" CASCADE;
DROP TABLE IF EXISTS "tokens_dispositivo" CASCADE;
DROP TABLE IF EXISTS "familiares" CASCADE;
DROP TABLE IF EXISTS "personas" CASCADE;

DROP TYPE IF EXISTS "EstadoRecuerdo" CASCADE;
DROP TYPE IF EXISTS "EstadoSesion" CASCADE;
DROP TYPE IF EXISTS "EstadoTurno" CASCADE;
DROP TYPE IF EXISTS "RolTurno" CASCADE;
DROP TYPE IF EXISTS "EstadoConsentimiento" CASCADE;
DROP TYPE IF EXISTS "EstadoLibro" CASCADE;
DROP TYPE IF EXISTS "EstadoCapitulo" CASCADE;
DROP TYPE IF EXISTS "NivelAlerta" CASCADE;
DROP TYPE IF EXISTS "Sensibilidad" CASCADE;
DROP TYPE IF EXISTS "RolFamiliar" CASCADE;
