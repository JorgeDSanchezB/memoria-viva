# ADR 009: reintentos, backoff y cuarentena de recuerdos

**Estado**: aceptada.

## Problema

La IA puede fallar por timeout, rate limit, error 5xx o contenido inválido. La transcripción puede fallar. Un recuerdo puede contener un dato inválido. Ninguno de estos fallos debe perder datos ni bloquear la conversación.

## Decisión

- El turno se guarda antes de llamar a la IA. El audio se guarda antes de transcribir.
- Las operaciones de IA y STT se reintenta con backoff exponencial configurable (`ia.maxReintentos`, `backoffInicialMs`, `backoffMultiplicador`, `backoffMaxMs`).
- Si se agotan los intentos, el turno pasa a `requiere_revision` con `errorCodigo`; la conversación sigue y la UI muestra un mensaje claro.
- Un recuerdo con datos inválidos pasa a `requiere_revision` (cuarentena) y queda excluido de los capítulos hasta que la familia lo valide.
- Los fallos de seguridad (tamaño, profundidad, claves peligrosas) se rechazan con 422 y no se almacenan.

## Coste

- Hay que modelar estados y errores adicionales.
- La familia debe revisar la cuarentena.
- Los reintentos consumen tiempo y recursos.

## Alternativa descartada

Fallar y descartar el turno o el recuerdo. Se descartó porque pierde información valiosa y silencia errores. También se descartó reintentar indefinidamente: podría saturar el proveedor y nunca terminar.

## Consecuencias

- El audio y la transcripción se conservan aunque la IA falle.
- La UI nunca se queda bloqueada: muestra el estado y permite reintentar o cerrar.
- La cuarentena es visible y auditable en el panel.
