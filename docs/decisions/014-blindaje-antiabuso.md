# ADR 014: blindaje anti-abuso de la web y la API

**Estado**: aceptada.

## Problema

La fase 7 dejó la aplicación funcionando, pero con la puerta abierta en varios
sitios a la vez: `helmet` iba con `contentSecurityPolicy: false`, no había
límites por ruta más allá del global, ningún control de `Origin`, ningún tope de
tamaño comprobado antes de leer el cuerpo, y el audio y las fotos distinguían
entre «no existe» y «no es tuyo», lo que permitía deducir qué había.

## Decisión

1. **CSP real con nonce por petición.** Un middleware de Next genera un nonce,
   lo pone en la cabecera `Content-Security-Policy` y lo envía también en la
   petición para que Next lo estampe en sus etiquetas `<script>`. `script-src`
   queda en `'self' 'nonce-…'`, sin `'unsafe-inline'`. Los estilos sí permiten
   `'unsafe-inline'`: la lista virtual de recuerdos y algún renderizador usan el
   atributo `style`.
2. **Renderizado por petición.** Next solo aplica el nonce a lo que renderiza en
   el momento. Las páginas prerrenderizadas se sirven con
   `"nonce":"$undefined"` y el navegador bloquearía todos los scripts. Por eso el
   layout raíz declara `dynamic = 'force-dynamic'`.
3. **Cabeceras en la API.** `helmet` con la política de `config/limits.yaml`,
   HSTS, `X-Content-Type-Options`, `Referrer-Policy` y `X-Frame-Options`. La
   `Permissions-Policy` se pone a mano porque helmet 8 ya no la trae: la API
   deniega cámara, ubicación y micrófono; el micrófono solo se permite en `/ella`
   desde el middleware.
4. **Límites por ruta.** `seguridad.rateLimitLoginPerMin`,
   `rateLimitRegistroPerMin`, `rateLimitTurnosPerMin` y
   `rateLimitSubidasPerMin`, todos en configuración.
5. **Bloqueo progresivo del inicio de sesión.** `ServicioBloqueoLogin` cuenta
   fallos por cuenta y por IP dentro de una ventana y cierra la puerta
   `loginBloqueoMs`. Un acierto limpia el contador de la cuenta; el de la IP
   sigue su ventana, que es lo que frena a quien prueba muchas cuentas.
6. **Origen de confianza.** Las peticiones que cambian estado con `Origin` o
   `Referer` ajenos reciben `403`. Se comparan los nombres de anfitrión del
   `Host`, del `x-forwarded-host` (el proxy conserva el nombre público) y la
   lista `seguridad.origenesPermitidos`.
7. **Tope temprano de tamaño.** Antes de leer el cuerpo se compara
   `content-length` con el tope de la ruta —JSON, audio o foto— y se responde
   `413`.
8. **Sin filtraciones por referencia.** Un enlace de dispositivo que pide el
   audio o la foto de otra persona recibe el mismo `404` que si no existiera.
9. **`docs/amenazas.md`** con el modelo de amenazas para los cuatro perfiles:
   atacante externo, troll, usuario abusivo con credenciales y familia con acceso
   legítimo y mal uso.

## Coste

- Las páginas ya no se sirven como HTML estático: se renderizan por petición. En
  esta aplicación el HTML es una cáscara que carga los datos por API, así que el
  coste es pequeño, pero se pierde el cacheo de HTML en un CDN.
- Los contadores de límite y de bloqueo viven en memoria del proceso. Con una
  sola instancia de API es suficiente; con varias haría falta Redis.
- La comprobación de origen depende de que el proxy conserve el anfitrión. Si un
  despliegue raro no lo hace, hay que añadir el origen público a
  `seguridad.origenesPermitidos` o las acciones del panel fallarán con `403`.

## Alternativa descartada

- **CSP sin nonce, con `'unsafe-inline'` en `script-src`.** Es mucho más simple
  y no obliga a renderizar por petición, pero deja la CSP casi decorativa: con
  el JWT en `localStorage`, el objetivo principal de la CSP es precisamente
  impedir que se ejecute un script inyectado.
- **CSP con `'strict-dynamic'`.** Más estricta todavía, pero probarla con los
  guiones de arranque de Next exigía verificar cada carga dinámica de chunk. Con
  el nonce ya se cierra el paso a lo inline y el riesgo añadido era mayor que la
  ganancia.
- **Poner el nonce sin renderizar por petición.** Se probó: Next sirve
  `"nonce":"$undefined"` en el HTML estático y las páginas quedan en blanco. Se
  comprobó con el HTML servido antes de decidir.

## Consecuencias

- El HTML depende de `dynamic = 'force-dynamic'`: quitarlo rompe la CSP y, con
  ella, la aplicación. La prueba `apps/web/e2e/seguridad.spec.ts` comprueba que
  todas las etiquetas `<script>` del HTML servido lleven el nonce de la cabecera,
  así que el fallo se ve de inmediato.
- La suite de pruebas crece con `apps/api/test/blindaje.test.ts` (10 casos) y
  `apps/web/e2e/seguridad.spec.ts` (2 casos): los controles de esta decisión no
  son configuración muerta, se ejecutan.
