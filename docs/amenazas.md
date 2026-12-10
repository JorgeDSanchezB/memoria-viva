# Modelo de amenazas

Qué protege Memoria Viva, de quién y con qué. Escrito para poder discutirlo con
la familia antes de darle acceso a nada. Cada control indica cómo se comprueba.

## Qué se protege

| Activo | Por qué importa | Dónde vive |
| --- | --- | --- |
| Audio bruto de la voz | Es la voz de una persona mayor, irrepetible | Disco local o S3 (`/data/audio`), nunca en un tercero |
| Transcripciones y recuerdos | Su historia de vida, con nombres y lugares reales | PostgreSQL (JSONB) o repositorio en memoria |
| Fotos de familia | Imágenes de personas identificables | Disco local o S3 (`/data/fotos`) |
| Texto que se envía a la IA | Sale del recinto: es el único dato que viaja | HTTPS al proveedor elegido (ADR 008) |
| Token del panel (JWT) | Abre todo lo anterior | Cookie `HttpOnly` del navegador de la familia |
| Enlace de dispositivo (`?t=`) | Abre la conversación de una persona concreta | URL del móvil de esa persona, cambiada por una cookie `HttpOnly` al abrirla |

## Quién puede atacar

### 1. Un atacante externo (hacker, bot, escáner)

Busca lo de siempre: entrar sin credenciales, sacar datos, tumbar el servicio.

**Controles**

- Sin consentimiento activo no hay sesiones ni texto hacia la IA (regla 6 del
  proyecto). Revocar corta los turnos siguientes.
- El audio y las fotos nunca salen del sistema y solo se sirven con JWT de
  familia o con el enlace de la persona dueña. Un enlace de una persona que pide
  el audio de otra recibe el mismo `404` que si no existiera: no puede distinguir
  qué grabaciones hay. *(prueba: `blindaje.test.ts`, «audio y fotos: sin
  filtraciones entre personas»)*
- Las referencias son UUID aleatorios (`<uuid>.webm`, `<uuid>.<ext>`), no
  correlativos, así que no se pueden adivinar. El adaptador local rechaza
  cualquier referencia con `/` o `..`.
- Fuerza bruta: además del límite por minuto, el bloqueo progresivo cierra la
  cuenta o la IP tras varios fallos seguidos. *(prueba: `blindaje.test.ts`,
  «bloqueo progresivo de inicio de sesión»)*
- Límites por ruta: inicio de sesión, alta de familia y subidas tienen su propio
  tope, más estrecho que el global. *(config: `seguridad.*PerMin`)*
- Antes de leer el cuerpo se compara `content-length` con el tope de la ruta: una
  petición de gigabytes se corta sin consumir memoria. *(prueba:
  `blindaje.test.ts`, «topes de tamaño por ruta»)*
- Las peticiones que cambian estado con un `Origin` o `Referer` ajenos se
  rechazan con `403`. *(prueba: `blindaje.test.ts`, «origen de confianza…»)*
- CSP con nonce por petición en las páginas: `script-src 'self' 'nonce-…'`, sin
  `unsafe-inline`. La API responde con `default-src 'none'`. *(pruebas:
  `seguridad.spec.ts` y `blindaje.test.ts`)*
- La sesión viaja en una cookie `HttpOnly` + `SameSite=Strict`: el JavaScript de
  la página no puede leer el token y otro sitio no la recibe. Las peticiones que
  cambian estado y llegan con cookie pero sin `Origin` se rechazan. *(pruebas:
  `sesion-cookie.test.ts` y `seguridad.spec.ts`)*
- HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
  `X-Frame-Options: DENY` y `Permissions-Policy` (micrófono solo en `/ella`).
  *(pruebas: `seguridad.spec.ts`, «el micrófono solo se permite donde se graba»)*
- El enlace del móvil se canjea al abrirlo por la cookie del dispositivo y el
  `?t=` desaparece de la barra de direcciones; las fotos ya no lo llevan en la
  URL. *(prueba: `sesion-cookie.test.ts` y `e2e/ella.flujos.spec.ts`)*
- Los enlaces de dispositivo caducan (`seguridad.enlaceDispositivoDias`, 365 por
  defecto) y la fecha se muestra en Ajustes. Copiar la URL del móvil ya no abre
  la conversación para siempre. *(pruebas: `dispositivo-caducidad.test.ts`)*
- Los contadores de límites y de bloqueo pueden compartirse entre instancias con
  `CONTADORES_MODE=redis`: todas suman en el mismo sitio, no una por proceso.
  *(prueba: `contadores-redis.test.ts`, con un doble del cliente; ver ADR 016)*
- El alta de la primera familia exige `REGISTRO_TOKEN` (cabecera
  `x-registro-token`), así que quien llegue antes a una API publicada sin
  estrenar no puede reclamar la cuenta. En producción el arranque se niega sin
  él. *(prueba: `registro-token.test.ts`)*

**Lo que queda abierto**

- No hay defensa de red: sin proxy inverso, sin WAF y sin límite de conexiones,
  un ataque volumétrico tumba el servicio. Eso se resuelve delante, no aquí.
- Los contadores siguen en memoria por defecto, que basta con un solo
  contenedor. Si la API se escala sin poner `CONTADORES_MODE=redis`, cada
  instancia cuenta por su cuenta y el umbral se multiplica por el número de
  instancias.
- La ruta a Redis está probada con un doble del cliente, no contra un servidor
  Redis real en este entorno (igual que la cola BullMQ).

### 2. Un troll (busca ruido, no datos)

Prueba a llenar la conversación de basura, provocar alertas falsas o dejar el
panel inservible.

**Controles**

- Tope de turnos por sesión (`sesion.maxTurnos`) y de duración
  (`sesion.maxDuracionMs`), con cierre por inactividad.
- Límite por minuto en los turnos y en las subidas.
- Las alertas se guardan con su sesión y se pueden resolver una a una; un fallo
  del canal externo no pierde el turno (`ia-fallos.test.ts`).
- La cuarentena no descarta: un recuerdo inválido queda `requiere_revision` y
  fuera de los capítulos, así que el ruido no llega al libro.
- Tope diario de respuestas por persona (`sesion.maxTurnosPorDia`), apagado por
  defecto: si se enciende, una persona no puede encadenar sesiones sin fin el
  mismo día. *(prueba: `tope-diario.test.ts`)*

**Lo que queda abierto**

- Si una familia enciende el tope diario, una conversación larga y buena puede
  cortarse a mitad. Por eso viene en `0`: se activa cuando hay un problema, no
  antes.

### 3. Un usuario abusivo con credenciales propias

Tiene cuenta o enlace, pero hace un uso que perjudica: descarga y publica la
historia, borra recuerdos por enfado, comparte el enlace con quien no debe.

**Controles**

- Borrar una persona exige escribir `BORRAR <nombre>` exacto.
- Revocar el consentimiento bloquea turnos nuevos desde ese enlace.
- Borrar un dispositivo invalida su enlace al instante (`audio.test.ts`).
- La exportación completa deja el sistema como JSON: es el punto de fuga real, y
  por eso conviene limitarla a quien administra.
- Las fotos y el audio no se pueden listar desde fuera: hace falta conocer la
  referencia o pasar por el panel.
- Queda registro de auditoría de cada acción sensible (exportar, borrar, editar,
  otorgar o revocar, crear o revocar un enlace, cambiar la contraseña), con la
  cuenta familiar, la fecha, la IP y la persona afectada. El rastro sobrevive al
  borrado de la persona. *(prueba: `auditoria.test.ts`)*
- Dar acceso ya no obliga a compartir la contraseña de administración: se crea
  otra cuenta con una contraseña temporal y un rol. Un `lector` ve el panel y el
  libro, pero no exporta, no ve la auditoría y no cambia nada. *(pruebas:
  `familia-lector.test.ts` y `e2e/solo-lectura.spec.ts`)*

**Lo que queda abierto**

- El rol `lector` es de panel completo: ve a todas las personas acompañadas. No
  hay permisos por persona; si se acompaña a dos familias distintas, hay que
  separarlas en despliegues separados.

### 4. La familia, con acceso legítimo y mal uso

Es el caso más delicado: la misma persona que cuida es la que puede exponer la
intimidad de la otra, con o sin mala intención (reenviar una foto, leer el libro
en voz alta, dejar la sesión abierta en un móvil compartido).

**Controles**

- El audio se purga automáticamente a los 365 días
  (`retencion.audioDias`) y la transcripción se conserva: menos voz cruda
  guardada sin permiso explícito.
- El token del panel vive en una cookie `HttpOnly` y caduca por inactividad:
  cada uso reemite la cookie con la ventana completa (`JWT_TTL_HOURS`, 12 horas
  por defecto). Cerrar sesión la borra y la contraseña se cambia desde el panel.
  *(pruebas: `sesion-cookie.test.ts`)*
- El enlace del móvil caduca solo y se revoca desde Ajustes; el panel muestra la
  fecha de caducidad de cada enlace.
- El acceso se puede repartir: una cuenta `lector` mira sin poder exportar,
  borrar ni cambiar nada, y cada cuenta tiene su contraseña. *(pruebas:
  `familia-lector.test.ts`)*
- `docs/privacidad.md` deja por escrito qué se guarda y qué se envía.

**Lo que queda abierto**

- La sesión sigue abierta en un móvil compartido: quien abra el navegador
  después entra al panel hasta que caduque por inactividad o alguien cierre
  sesión. Es el precio de no pedir la contraseña cada vez.
- No hay segundo factor.

## Decisiones de diseño que sostienen lo anterior

1. Solo se envía a la IA texto transcripto y con consentimiento vigente; el audio
   bruto no sale nunca (ADR 008).
2. El panel y la conversación son la misma web en el mismo origen: no hay CORS
   abierto, así que otro sitio no puede leer las respuestas con un navegador.
3. La CSP se apoya en un nonce por petición y, para lograrlo, las páginas se
   renderizan por petición en vez de prerrenderizarse (ADR 014).
4. La sesión va en una cookie `HttpOnly` con `SameSite=Strict`; el navegador de
   la familia no guarda ningún token, y el enlace del móvil se canjea una sola
   vez (ADR 017).

## Cómo se comprueba

```bash
npm test                    # 99 pruebas, incluidas las de blindaje, auditoría, sesión y roles
npm run test:e2e            # 24 ejecuciones, incluidas CSP, cookie de sesión y solo lectura
npm run config:validate     # límites y cabeceras válidos
```

Lo que **no** está verificado en este entorno: `docker compose up --build`, la
migración contra PostgreSQL real, un servidor Redis real y cualquier prueba con
el proveedor de IA de pago. Ver `docs/informe-arbitro.md` y el traspaso de
`AGENTS.md`.

## Revisión

Este documento hay que revisarlo cuando cambie cualquiera de estos puntos: cómo
se autentica la familia, dónde se guarda el audio, qué se envía a la IA, o si el
servicio deja de ser un único proceso. Última revisión: 2026-12-10 (sesión en
cookie `HttpOnly`, auditoría, caducidad de enlaces y contadores compartidos).
