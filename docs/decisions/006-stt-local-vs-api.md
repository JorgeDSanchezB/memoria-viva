# ADR 006: transcripción local frente a API de terceros

**Estado**: aceptada.

## Problema

El audio de la entrevistada contiene información íntima (salud, duelos, economía doméstica). Enviarlo a un tercero implica un riesgo de privacidad y una dependencia de red. La voz de una persona mayor puede ser más lenta o menos nítida, lo que exige buen reconocimiento.

## Decisión

- STT local con `faster-whisper` cuando está disponible (`STT_MODE=whisper`, servicio local).
- Alternativa sin infraestructura: Web Speech API en el navegador (`STT_MODE=webspeech`), que transcribe en el dispositivo y solo envía el texto.
- Modo demo (`STT_MODE=demo`) para desarrollo y pruebas. Usa el texto que el navegador ya transcribió y no inventa una respuesta cuando no llega texto.
- El audio bruto se guarda en almacenamiento propio (local o MinIO) y nunca se envía a un tercero.

## Coste

- Whisper local consume CPU y requiere un servicio adicional.
- Web Speech API depende del navegador y puede no estar disponible.
- Hay que mantener tres adaptadores del mismo puerto.

## Alternativa descartada

API de transcripción en la nube. Se descartó porque enviaría audio íntimo a un tercero y crearía dependencia de red y coste por minuto. También se descartó enviar el audio a DeepSeek: el proveedor recibe texto, no audio.

## Consecuencias

- El audio se conserva aunque la transcripción falle; el trabajo se reintenta.
- Un error que no puede mejorar (por ejemplo, un audio sin texto) no se reintenta: el turno queda para revisión y la persona puede escribirlo.
- La privacidad por diseño: el audio no sale de la infraestructura de la familia.
- La calidad del reconocimiento se puede ajustar con el umbral de confianza configurado.
