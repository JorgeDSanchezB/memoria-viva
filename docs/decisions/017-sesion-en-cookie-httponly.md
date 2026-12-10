# ADR 017: la sesión del panel vive en una cookie `HttpOnly`

**Estado**: aceptada. Sustituye al ADR 015.

## Problema

El ADR 015 dejó el token del panel en `localStorage` con la CSP como única
barrera. Era el riesgo declarado más serio de la aplicación: cualquier XSS que
saltara la CSP leía el token y abría todos los recuerdos, las fotos y el audio de
la familia. Además el token viajaba en la URL del enlace del móvil (`?t=`), que
queda en el historial, en los logs del proxy y en cualquier copia que se reenvíe.

## Decisión

1. **Cookie `HttpOnly`, `SameSite=Strict`, `Path=/` y `Secure` en producción.**
   El panel (`mv_sesion`) y el móvil (`mv_dispositivo`) usan cookies, no
   `localStorage`. Los nombres viven en `seguridad.sesion` de
   `config/limits.yaml`; `HttpOnly` y `SameSite` no son configurables a propósito.
2. **El `?t=` se canjea una sola vez.** `/ella?t=…` llama a
   `POST /api/v1/ella/enlace`, que valida el enlace y responde con la cookie
   `mv_dispositivo` con la vida que le quede al enlace. La página borra el
   parámetro de la barra de direcciones con `history.replaceState` antes de pedir
   nada más. Las fotos ya no llevan `?t=`: la etiqueta `<img>` manda la cookie.
3. **CSRF: `SameSite=Strict` más origen obligatorio.** La comprobación de origen
   que ya existía (fase 8.3) se endurece: si una petición que cambia estado llega
   **con cookie de sesión y sin `Origin`/`Referer`**, se rechaza con `403`. Un
   navegador manda `Origin` en `POST`, `PATCH` y `DELETE`, incluso en el mismo
   sitio; un cliente de API que use `Authorization: Bearer` queda fuera de la
   regla porque otro sitio no puede ponerle cabeceras.
4. **La sesión caduca por inactividad.** Cada petición autenticada por cookie
   reemite el token con la ventana completa (`JWT_TTL_HOURS`): la sesión no
   muere a las 12 horas de haber entrado, sino a las 12 horas de la última
   petición. El token viejo sigue siendo válido hasta su `exp`, pero deja de
   viajar.
5. **`Bearer` se mantiene para clientes de API y pruebas.** No reintroduce el
   riesgo: lo que se elimina es que el navegador de la familia guarde el token
   donde un script lo pueda leer. El cuerpo del login sigue devolviendo `token`
   por compatibilidad; el panel lo ignora.
6. **Cerrar sesión borra la cookie** (`POST /api/v1/auth/logout`, con `Max-Age=0`
   y los mismos atributos) y el móvil puede desvincularse
   (`DELETE /api/v1/ella/enlace`). El token en sí no se puede revocar —es sin
   estado—, pero deja de viajar y caduca solo.

## Coste

- La API debe conocer el nombre de la cookie en cada ruta que no pasa por el
  gancho de autenticación: audio y fotos lo resuelven en un único
  `identidadDeLaPeticion`.
- El token del enlace existe en la URL hasta que la página lo canjea: queda en el
  historial del primer acceso. El canje lo borra en cuanto corre el JavaScript;
  no hay forma de evitarlo del todo sin un formulario intermedio.
- Renovar la cookie en cada petición añade una cabecera `Set-Cookie` a las
  respuestas del panel. Es un HMAC de 32 bytes, no una escritura.
- La caducidad por inactividad depende del reloj del servidor y de que el
  navegador acepte la cookie reemitida; en un navegador con cookies bloqueadas no
  hay sesión (antes había `localStorage`).

## Alternativa descartada

- **Cookie sin comprobación de origen**, confiando solo en `SameSite=Strict`. Es
  razonable, pero deja la defensa en manos del navegador: un navegador antiguo o
  una cookie de otro sitio reenviada por un proxy rompen el supuesto. La regla de
  «cookie sin origen, `403`» cuesta tres líneas y protege también el enlace del
  móvil, que puede cambiar estado (turnos).
- **Token CSRF adicional (double submit).** Añade una ida y vuelta y estado en el
  cliente para una defensa que el origen ya da. Si algún día se sirve la web
  desde otro dominio, habrá que revisarlo.
- **Sesiones en servidor con tabla y revocación real.** Es lo correcto para
  revocar al instante, pero mete una consulta por petición en el camino crítico.
  El `SameSite` + `exp` corto + auditoría cubren el caso de esta aplicación.

## Consecuencias

- `apps/api/test/sesion-cookie.test.ts` (5 casos) comprueba los atributos de la
  cookie, que la cookie sola abre el panel, que una petición con cookie y sin
  origen recibe `403`, que el `Bearer` sigue valiendo para la API, el borrado al
  cerrar sesión y el canje del enlace (incluido el caducado).
- `e2e/seguridad.spec.ts` comprueba en Chromium, a través del proxy de Next, que
  la cookie llega con `HttpOnly`/`SameSite=Strict` y que ni `document.cookie` ni
  `localStorage` contienen el token.
- `e2e/ella.flujos.spec.ts` comprueba que el `?t=` desaparece de la URL tras el
  canje.
- El ADR 015 queda como historia: su razonamiento sobre la CSP sigue siendo
  válido, pero ya no es la única barrera.