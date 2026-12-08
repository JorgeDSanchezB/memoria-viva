# ADR 013: pruebas de integración sin Docker en el entorno de construcción

**Estado**: aceptada.

## Problema

El proyecto especifica Vitest + Testcontainers + Playwright. En el entorno donde se ha construido este entregable no hay Docker, por lo que Testcontainers no puede levantar PostgreSQL. Afirmar que las pruebas de base de datos se ejecutaron sería falso.

## Decisión

- Las pruebas de servicios y API usan repositorios en memoria que implementan los mismos puertos que los repositorios Prisma. Ejercitan el contrato, la paginación, la cuarentena, el consentimiento y los fallos de IA.
- Se añade una auditoría estática que impide `SELECT *` y exige `select` en cada `findMany`.
- La migración SQL se genera con `prisma migrate diff` y se valida el esquema con `prisma validate`.
- En un entorno con Docker se pueden ejecutar las mismas pruebas contra PostgreSQL levantando Testcontainers; el puerto de repositorios permite sustituir el adaptador sin cambiar los casos de uso.

## Coste

- La capa SQL real (tipos enum, índices GIN, cascadas) no se ejecuta en este entorno.
- Hay que mantener dos implementaciones de repositorio.
- La auditoría estática no sustituye a una prueba de integración real.

## Alternativa descartada

Omitir las pruebas de integración y declararlas verificadas. Se descartó por deshonestidad epistémica. También se descartó bloquear todo el desarrollo hasta tener Docker: el contrato de puertos permite probar el núcleo con fiabilidad razonable.

## Consecuencias

- `npm test` funciona sin Docker ni red.
- El informe del árbitro marca la ejecución real de PostgreSQL y `docker compose up` como **no verificadas**, con los comandos para reproducirlas.
- En CI con Docker se recomienda añadir una tarea que levante PostgreSQL y ejecute la migración antes de las pruebas.
