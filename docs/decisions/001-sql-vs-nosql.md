# ADR 001: PostgreSQL (SQL) frente a NoSQL

**Estado**: aceptada.

## Problema

Memoria Viva guarda datos muy relacionados: personas, consentimientos, sesiones, turnos, recuerdos, capítulos, libros y alertas. Además necesita transacciones para el borrado en cascada, integridad referencial y búsqueda full-text en español. Un almacén documental facilitaría atributos variables, pero complicaría la consistencia.

## Decisión

PostgreSQL 16 como base de datos única. Las relaciones fuertes se modelan con claves foráneas y borrado en cascada; los atributos variables del recuerdo se guardan en JSONB (ver ADR 002). Prisma Migrate gestiona migraciones versionadas.

## Coste

- Esquema relacional que hay que migrar cuando cambia el modelo.
- Necesidad de un servicio de base de datos en el despliegue.
- La búsqueda por atributos JSONB requiere índices GIN y consultas cuidadosas.

## Alternativa descartada

MongoDB o Firestore. Se descartó porque el borrado en cascada y las relaciones persona-consentimiento-sesión son críticas para la privacidad, y porque la búsqueda full-text en español y las transacciones multi-tabla son más maduras en PostgreSQL.

## Consecuencias

- El borrado de una persona borra en cascada todos sus datos en una transacción.
- Los listados usan índices `(personaId, createdAt, id)`.
- La búsqueda full-text usa `pg_trgm` y GIN sobre atributos y texto.
