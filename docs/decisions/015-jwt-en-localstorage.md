# ADR 015: el JWT del panel sigue en `localStorage`

**Estado**: sustituida por el [ADR 017](017-sesion-en-cookie-httponly.md).

> Se conserva como historia. Su razonamiento sobre la CSP sigue en pie, pero el
> token ya no vive en `localStorage`: el ADR 017 lo lleva a una cookie
> `HttpOnly` + `SameSite=Strict`, con canje del enlace del móvil y regla de
> origen para las peticiones con cookie.

## Problema

El token del panel vive en `localStorage`. Es el mayor riesgo de la aplicación:
cualquier XSS que consiguiera ejecutarse lo leería y abriría todos los recuerdos,
las fotos y el audio de la familia. La alternativa estándar es una cookie
`httpOnly` + `SameSite`, que el script de la página no puede leer.

## Decisión

Mantener el token en `localStorage`, con estas condiciones, y dejar escrita la
migración para cuando se den:

1. **CSP con nonce, sin `'unsafe-inline'` en `script-src`** (ADR 014). Un script
   inyectado en el HTML no se ejecuta.
2. **No hay puntos de inyección de HTML.** Se revisó: ni
   `dangerouslySetInnerHTML`, ni `innerHTML`, ni `eval`, ni `new Function`, ni
   `document.write` en `apps/web/src`. Los textos los escapa React.
3. **El service worker nunca cachea respuestas autenticadas** ni nada de `/api/`
   (fase 8.2), así que el token no queda en una copia accesible sin sesión.
4. **Caducidad corta**: `JWT_TTL_HOURS` (12 por defecto) y cerrar sesión borra el
   token.
5. El riesgo queda declarado en `docs/amenazas.md` como el principal cabo suelto.

## Coste

- Un XSS que lograra saltarse la CSP se lleva el token íntegro: no hay segunda
  barrera.
- En un móvil compartido, quien abra el navegador después entra al panel sin
  escribir nada.

## Alternativa descartada

**Pasar a cookie `httpOnly` + `SameSite` ahora.** Es la solución correcta, pero
arrastra un cambio que no se puede verificar en este entorno: hay que añadir
protección CSRF (la cookie viaja sola), decidir `SameSite` y si el panel y la API
quedan en el mismo sitio, enseñar a los proxies a mandar credenciales, y rehacer
el flujo del enlace de dispositivo, que hoy pasa el token en `?t=` porque una
etiqueta `<img>` no puede poner cabeceras. Con Docker y un dominio real sin
poder probarse aquí, el cambio podía dejar la aplicación peor que ahora: un token
en `localStorage` protegido por CSP es un riesgo conocido y acotado; una cookie
mal configurada es un agujero abierto.

## Consecuencias

- La CSP pasa a ser estructural, no un adorno: si alguien añade
  `'unsafe-inline'` a `script-src` o quita el renderizado por petición, este ADR
  deja de sostenerse.
- Cualquier componente nuevo que pinte HTML de fuera (un renderizador de
  recuerdos que use `dangerouslySetInnerHTML`, por ejemplo) invalida el punto 2 y
  obliga a revisar esta decisión.
- Antes de exponer esto a internet conviene hacer la migración a cookie; queda
  anotada como pendiente en `AGENTS.md`.
