# ADR 007: Piper frente a Web Speech API para la voz

**Estado**: aceptada.

## Problema

La usuaria final puede tener fatiga visual y necesita oír las preguntas con claridad. La voz debe sonar natural en castellano y no puede depender de una conexión constante.

## Decisión

- Por defecto, Web Speech API (`TTS_MODE=webspeech`): no requiere infraestructura, funciona en el navegador y respeta el ritmo configurado.
- Alternativa opcional: Piper (`TTS_MODE=piper`), servidor local de síntesis neural, con voz en castellano y control de velocidad.
- La velocidad y el tono se configuran en `config/limits.yaml` (`tts.rate`, `tts.pitch`).
- La vista permite repetir la pregunta con **Repetir**.

## Coste

- La calidad de Web Speech API varía según el navegador y el dispositivo.
- Piper añade un servicio y un modelo que hay que desplegar.
- Hay que garantizar que el texto de la pregunta sea corto y claro.

## Alternativa descartada

Una API de voz comercial en la nube. Se descartó por coste, dependencia de red y privacidad. También se descartó no ofrecer voz: el canal primario es la voz y la usuaria debe poder oír las preguntas.

## Consecuencias

- La voz funciona sin credenciales en el modo por defecto.
- El botón **Repetir** siempre está disponible.
- La velocidad se ajusta a 0,9 por defecto para facilitar la comprensión.
