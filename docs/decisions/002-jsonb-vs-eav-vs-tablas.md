# ADR 002: JSONB frente a EAV y tablas por atributo

**Estado**: aceptada.

## Problema

Un recuerdo tiene atributos comunes (título, historia, etapa) y atributos que la familia puede ampliar (lugar, receta, personas mencionadas, notas privadas). Añadir un atributo nuevo no debe modificar controladores, servicios, repositorios ni fábricas. También hay que distinguir entre dato ausente, nulo, inválido y sensible.

## Decisión

- Los atributos variables se guardan en una columna `atributos JSONB`.
- Se validan contra un JSON Schema versionado (`config/esquema-recuerdos.v1.json`).
- El recuerdo guarda la versión del esquema con la que se validó.
- Los índices GIN sobre `atributos` y trigram sobre texto permiten búsqueda.
- `RecuerdoFactory` decide el estado: válido → `listo`; inválido → `requiere_revision` (cuarentena).
- Los campos `x-sensible` se excluyen del prompt de IA.

## Coste

- La base de datos no impone tipos dentro del JSONB; la validación vive en la aplicación.
- Consultas por atributos concretos requieren expresiones JSONB o índices GIN.
- Hay que gobernar el versionado del esquema y la migración de datos antiguos.

## Alternativas descartadas

- **EAV (entidad-attribute-value)**: una fila por atributo. Se descartó por la explosion de filas, la dificultad de validar tipos y el coste de reconstruir un recuerdo.
- **Tabla por atributo**: añadir una columna o tabla por cada campo. Se descartó porque exigiría migraciones y cambios en el código para cada atributo, justo lo que se quiere evitar.

## Consecuencias

- Añadir `lugar` es editar el esquema y reiniciar; no se toca el núcleo.
- Un atributo desconocido o inválido no se descarta: se guarda en cuarentena con sus errores.
- El tamaño, la profundidad, el número de atributos y las claves peligrosas se limitan por configuración.
