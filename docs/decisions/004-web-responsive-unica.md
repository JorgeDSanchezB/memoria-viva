# ADR 004: una sola web responsive frente a app nativa o builds separados

**Estado**: aceptada.

## Problema

La usuaria tiene 75 años, poca familiaridad tecnológica y un smartphone propio. No debe instalar nada ni aprender menús. La familia usa desktop y tablet. Hay que mantener una sola experiencia accesible en 390×844, 768×1024 y 1280×800.

## Decisión

Una única aplicación web responsive con Next.js 14 y Tailwind. La ruta `/ella` se adapta por breakpoints y no hay detección de user-agent. El manifest PWA permite «Añadir a pantalla de inicio» de forma opcional. No hay app nativa, React Native, Capacitor ni builds por dispositivo.

## Coste

- Hay que probar y ajustar la misma vista en tres tamaños.
- La voz depende de las APIs del navegador; el micrófono requiere HTTPS o localhost.
- El rendimiento depende del navegador del dispositivo.

## Alternativa descartada

App nativa o builds separados. Se descartó porque exigiría instalación obligatoria, distribución por tiendas y mantenimiento de tres bases de código. También se descartó detectar el dispositivo por user-agent: rompe la misma URL y complica las pruebas.

## Consecuencias

- La misma URL `/ella` funciona en móvil, tablet y desktop.
- `/ella` usa tipografía mínima de 24 px, botones de 64 px y un único botón primario por pantalla.
- La instalación a la pantalla de inicio es opcional y se ofrece desde el manifest.
