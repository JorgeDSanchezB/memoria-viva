# ADR 005: modo propio por defecto y modo acompañado como fallback

**Estado**: aceptada.

## Problema

El flujo natural es que la madre abra la web en su propio móvil. Pero puede fallar el móvil, estar de visita o preferir que la familia esté presente. El modo acompañado no debe convertirse en el camino principal ni confundir a la usuaria.

## Decisión

- Flujo por defecto: la madre abre `/ella?t=<token>` en su smartphone.
- Fallback opcional: el familiar abre `/ella` en su dispositivo, activa **Acompañar**, se lo pasa a la madre y, al terminar, pulsa **Devolver**.
- El toggle vive en la propia vista `/ella`; no hay una ruta distinta ni un menú.
- El familiar siempre ve los turnos en `/admin`, con o sin modo acompañado.

## Coste

- Hay que explicar el modo acompañado sin abrumar.
- El estado del toggle es local; no se persiste entre dispositivos.

## Alternativa descartada

Hacer del modo acompañado el flujo principal. Se descartó porque añade un paso a la usuaria y la hace depender de la familia. También se descartó una ruta `/acompanado` separada: duplicaría la vista y rompería la idea de una única web.

## Consecuencias

- El flujo por defecto no exige registro ni instalación.
- El modo acompañado está probado E2E: la madre conversa y el familiar ve el turno en el panel.
- La conversación y los turnos son los mismos en ambos modos.
