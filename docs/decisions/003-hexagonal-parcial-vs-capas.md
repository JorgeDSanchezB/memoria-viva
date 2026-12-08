# ADR 003: arquitectura hexagonal parcial frente a capas clásicas

**Estado**: aceptada.

## Problema

El proveedor de IA, el motor de transcripción, la voz y el canal de conversación pueden cambiar. El resto del sistema (recuerdos, consentimientos, sesiones) es estable y no necesita la indirección de puertos en todas las capas.

## Decisión

Arquitectura hexagonal solo en los módulos que cambian:

- `EntrevistadorIA` con `DeepSeekEntrevistador`, `FakeDeepSeekEntrevistador` y `SegundoProveedorEntrevistador`.
- `Transcriptor` con Whisper local, Web Speech y demo.
- `SintetizadorVoz` con Web Speech y Piper.
- `CanalConversacion` con canal web; WhatsApp y teléfono quedan como adaptadores futuros que requieren credenciales.

El resto usa capas clásicas: rutas → servicios de aplicación → repositorios → Prisma. El contenedor de dependencias es el único punto que conoce los adaptadores.

## Coste

- Más interfaces y un contenedor que mantener.
- Un cambio de proveedor exige un adaptador nuevo y su prueba, aunque no toque el núcleo.

## Alternativa descartada

Hexagonal completo en todo el sistema. Se descartó por la cantidad de interfaces sin beneficio real: un `RepositorioPersonas` no cambia de proveedor y añadiría código y complejidad. También se descartó un localizador de servicios global.

## Consecuencias

- Cambiar de proveedor es cambiar una variable de entorno y el adaptador inyectado.
- Los servicios no importan adaptadores concretos (lo comprueba una prueba estática).
- Se puede probar todo el núcleo con adaptadores falsos y repositorios en memoria.
