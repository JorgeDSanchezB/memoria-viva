# ADR 008: qué se envía a DeepSeek y qué no

**Estado**: aceptada.

## Problema

La IA necesita contexto para hacer una pregunta cálida y coherente, pero los datos son íntimos. Hay que decidir con precisión qué viaja al proveedor y bajo qué condiciones.

## Decisión

Se envía a DeepSeek, solo con consentimiento activo y con `IA_MODE=real`:

- El nombre de pila de la persona.
- La etapa de vida actual.
- La pregunta sugerida del banco configurado.
- Las últimas entradas de texto de la conversación (máximo configurable).
- Las señales de angustia detectadas, si las hay.

No se envía:

- Audio bruto, nunca.
- Atributos del recuerdo ni notas privadas marcadas con `x-sensible`.
- Datos de terceros sin consentimiento.
- Importes exactos ni datos clínicos.
- Tokens, contraseñas ni identificadores internos.

## Coste

- El modelo tiene menos contexto y puede repetir la pregunta sugerida.
- Hay que sanitizar y probar el prompt.
- La calidad depende del modelo y del precio del proveedor.

## Alternativa descartada

Enviar el historial completo y todos los atributos. Se descartó por fuga de datos íntimos y por coste de tokens. También se descartó no enviar nada: sin contexto, la IA no puede conducir una conversación.

## Consecuencias

- El prompt es auditable y se construye en un único módulo.
- La revocación del consentimiento detiene el envío de texto.
- El modo demo no usa red ni credenciales.
