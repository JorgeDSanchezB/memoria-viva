# ADR 011: extensión de atributos y tipos de recuerdo

**Estado**: aceptada.

## Problema

La familia puede necesitar un atributo nuevo (`lugar`) o un tipo de recuerdo nuevo (`receta`). El sistema debe admitirlo sin modificar controladores, servicios, repositorios ni fábricas.

## Decisión

- Atributos: esquema JSON versionado. Añadir `lugar` es editar `config/esquema-recuerdos.v1.json` y reiniciar. El panel y la exportación iteran el esquema, no campos fijos.
- Tipos: `config/tipos-recuerdo.yaml` define etiqueta, campos obligatorios/opcionales y plantilla de capítulo. Añadir un tipo es añadir una entrada y, si se quiere un renderizado específico, un componente en el registro del frontend.
- El backend no cambia: la fábrica valida contra el esquema y el tipo; el exportador recorre los atributos dinámicamente.

## Coste

- El esquema JSONB no impone tipos en la base de datos: la validación es responsable de la aplicación.
- Un tipo con renderizado específico exige código frontend y prueba.
- Hay que versionar y comunicar los cambios de esquema.

## Alternativa descartada

Añadir columnas o tablas por atributo y un enum por tipo. Se descartó porque exigiría migraciones y cambios en el núcleo para cada extensión. También se descartó un EAV genérico: complica la lectura y la validación.

## Consecuencias

- Hay pruebas end-to-end que añaden `lugar` solo con configuración y ven el resultado en panel y exportación.
- Hay pruebas que añaden `receta` solo con configuración y un renderizador, y verifican renderizado, paginación y exportación.
- La regla del «carro» se cumple: extender datos compatibles no toca el núcleo.
