# ADR 012: paginación por cursor y virtualización

**Estado**: aceptada.

## Problema

Un listado de recuerdos puede crecer hasta miles de elementos. La paginación por offset se degrada y produce duplicados o saltos cuando se insertan o borran filas. El frontend no puede renderizar miles de filas.

## Decisión

- Todos los endpoints de listado aceptan `?limit=` y `?cursor=`.
- El cursor es opaco para el cliente: base64url de `createdAt|id`. El servidor ordena por `createdAt DESC, id DESC` y usa el índice `(personaId, createdAt, id)`.
- El límite por defecto y el máximo se configuran en `config/limits.yaml`.
- El frontend usa `@tanstack/react-virtual` con claves estables (el id del recuerdo, nunca el índice).
- Las consultas Prisma seleccionan columnas explícitas; no hay `SELECT *`.

## Coste

- El cliente no puede saltar a una página arbitraria.
- Hay que mantener el cursor y el orden en cada repositorio.
- La virtualización requiere alturas estimadas y cuidado con el scroll.

## Alternativa descartada

Offset/Limit. Se descartó por duplicados y saltos con datos cambiantes y por el coste O(n) de saltar páginas. También se descartó cargar todos los recuerdos: no escala y consume memoria.

## Consecuencias

- La primera página responde en tiempo estable con 5.000 recuerdos.
- El cursor es estable entre llamadas y no contiene separadores legibles.
- La lista renderiza solo las filas visibles.
