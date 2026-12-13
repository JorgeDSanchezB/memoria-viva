# AGENTS.md

Guía operativa para agentes y personas que trabajan en Memoria Viva.

## Qué es

Memoria Viva es una **aplicación web responsive** (Next.js, un solo build) para
que una persona mayor reconstruya su historia de vida mediante entrevistas
conversacionales con IA. La familia administra, cura, exporta y borra los datos
desde `/admin`; la usuaria conversa desde `/ella` en su propio móvil, sin
instalar nada.

No hay app nativa ni envoltorio tipo Capacitor o React Native: la misma web se
sirve por HTTPS y se adapta con breakpoints (regla 3). Se puede **instalar como
PWA** desde el navegador (`manifest.webmanifest` + service worker, arranque en
`/ella`), pero instalarla es opcional: el enlace `/ella?t=…` abre la
conversación directamente.

### Cómo la usa la familia

1. Quien administra crea la cuenta de la familia (con `REGISTRO_TOKEN` la
   primera vez) y da de alta a la persona acompañada en `/admin/ajustes`.
2. Otorga el consentimiento y crea un enlace de dispositivo; el panel lo muestra
   una sola vez y el enlace caduca solo.
3. Ese enlace se abre en el móvil de la persona. Se canjea por una cookie
   `HttpOnly` y desaparece de la barra de direcciones.
4. La persona conversa: la pregunta se lee en voz alta, ella responde hablando o
   escribiendo, y cada respuesta se guarda antes de transcribirse.
5. La familia entra a `/admin` desde su propio dispositivo para revisar turnos,
   curar recuerdos, generar el libro y exportarlo o borrarlo todo.

### Interfaz gráfica

Pantallas de la usuaria (`/ella`, pensada para móvil): pregunta grande leída en
voz alta, botones Hablar / Repetir / Escribir / Acompañar / Cerrar, y el modo
texto con «Escribe tu respuesta» y Enviar. Texto mínimo de 24 px, botones de
64 px y un único botón primario por pantalla (regla 8).

Pantallas de la familia (`/admin`): acceso y alta (`/admin/login`,
`/admin/registro`), inicio con resumen, últimos turnos y alertas, listado
virtualizado de recuerdos con filtros y edición, libro con generación y
exportación HTML/PDF, ajustes (consentimiento, enlace del móvil, personas con
acceso, exportar y borrar, actividad) y cuenta (contraseña). Un rol `lector` ve
todo eso sin los controles de cambio.

## Comandos

```bash
npm install
npx playwright install chromium   # solo la primera vez
npm run build          # shared + api + web
npm test               # pruebas Vitest de la API
npm run test:e2e       # pruebas Playwright (conversación, panel, ajustes, libro, axe, seguridad, service worker)
npm run config:validate
npm run audio:purge -w @memoria-viva-api   # purga manual del audio caducado
```

Arranque con Docker:

```bash
cp .env.example .env
docker compose up --build
```

Arranque sin Docker (demo):

```bash
cd apps/api
IA_MODE=demo REPO_MODE=memoria QUEUE_MODE=memoria \
JWT_SECRET=clave-de-desarrollo-1234567890 \
CONFIG_DIR=../../config npx tsx src/server.ts
```

## Reglas del proyecto

1. **Cero hardcoding de negocio.** Preguntas, tipos, límites, voces, umbrales y modelo viven en `config/` o en variables de entorno validadas con Zod.
2. **Puerto/adaptador solo donde cambia.** `EntrevistadorIA`, `Transcriptor`, `SintetizadorVoz`, `CanalConversacion`. El resto usa capas clásicas.
3. **Un solo build web.** No hay app nativa ni builds por dispositivo. `/ella` se adapta con breakpoints y no usa user-agent.
4. **Paginación por cursor.** Todos los listados aceptan `limit` y `cursor`; el cursor es opaco. Las listas grandes se virtualizan con `@tanstack/react-virtual` y claves estables.
5. **Nunca se pierde el audio.** Se guarda antes de transcribir; si la transcripción falla, se reintenta. El audio nunca se envía a un tercero.
6. **Consentimiento explícito y revocable.** Sin consentimiento activo no hay sesiones ni envío de texto a la IA. Revocar bloquea nuevos turnos.
7. **Cuarentena, no descarte.** Un recuerdo inválido queda `requiere_revision`, con errores visibles, fuera de los capítulos.
8. **Accesibilidad.** `/ella` usa 24 px mínimo, botones de 64 px, contraste AA y un único botón primario por pantalla.
9. **Honestidad epistémica.** No se afirma que algo se ejecutó si no se ejecutó. El informe del árbitro distingue verificado de no verificado.

## Estructura

```text
apps/api/src/config       entorno y configuración validada
apps/api/src/domain       tipos, errores, fábrica, paginación, IA
apps/api/src/ports        interfaces de infraestructura
apps/api/src/adapters     DeepSeek, fake, STT, TTS, audio, cola, exportación, repositorios, contadores
apps/api/src/services     casos de uso
apps/api/src/http         rutas, esquemas, plugins, app
apps/api/prisma           esquema, migración y seed
apps/web/src/app          /ella y /admin
apps/web/src/middleware   cabeceras de seguridad y CSP con nonce
apps/web/public/sw.js     service worker (precache de la shell)
apps/web/e2e              pruebas Playwright
config                    límites, preguntas, tipos, alertas, esquema JSON
docs/decisions            ADR 001-018
docs/api                  OpenAPI
docs/amenazas.md          modelo de amenazas
```

## Convenciones de nombres

- Código e identificadores en inglés.
- Textos visibles, documentación y términos de dominio en castellano.
- `snake_case` en columnas SQL, `camelCase` en TypeScript.
- Los identificadores de pregunta y tipo son estables y se versionan en `config/`.

## Decisiones relevantes

- PostgreSQL + JSONB para atributos extensibles (ADR 001, 002).
- Hexagonal parcial (ADR 003).
- Web única responsive (ADR 004).
- Modo propio por defecto y acompañado como fallback (ADR 005).
- STT local y TTS Web Speech/Piper (ADR 006, 007).
- El audio nunca sale; solo texto transcripto con consentimiento (ADR 008).
- Reintentos con backoff y cuarentena (ADR 009).
- Modelo y precio de IA configurables (ADR 010).
- Extensión por esquema y renderizadores (ADR 011).
- Cursor opaco y virtualización (ADR 012).
- Pruebas de integración sin Docker en este entorno (ADR 013).
- Blindaje anti-abuso: CSP con nonce, límites por ruta y bloqueo de login (ADR 014).
- La sesión del panel y la del móvil viven en cookies `HttpOnly` + `SameSite=Strict`, con caducidad por inactividad y CSRF por origen (ADR 017, sustituye al 015).
- Auditoría en base de datos, caducidad de enlaces de dispositivo y contadores compartidos opt-in con Redis (ADR 016).
- Rol `lector` de solo lectura, alta de cuentas con contraseña temporal, `REGISTRO_TOKEN` para la primera familia y tope diario opcional por persona (ADR 018).

## Registro de fases

| Fase | Estado | Evidencia |
| --- | --- | --- |
| 1. Plan estratégico | Completada | README, ADR 001-018 |
| 2. Modelado de datos | Completada | `prisma/schema.prisma`, migración, JSON Schema |
| 3. Contratos API | Completada | `docs/api/openapi.yaml`, rutas y esquemas Zod |
| 4. Inserción extensibles | Completada | `RecuerdoFactory`, validador de esquema, pruebas |
| 5. Renderizado dinámico | Completada | `renderers.tsx`, lista virtual, pruebas E2E |
| 6. Código | Completada | build y pruebas ejecutadas |
| 7. Endurecimiento | Completada | audio multipart, onboarding, alertas externas, fotos, libro narrado, `/health`, OpenAPI y privacidad |
| 8. Deuda y seguridad | Completada | purga de audio, dependencias, E2E de Ajustes/Libro, axe, service worker y blindaje anti-abuso. Queda por verificar el despliegue real (ver traspaso) |
| 9. Sistema de diseño | Completada | revisión adversarial en 390x844 y 1280x800, tokens y escala tipográfica, `/ella` sin desbordes, panel/libro/ajustes con orilla común y columna de margen |
| 10. Conversación → archivo | Completada | cada turno respondido deja un recuerdo en borrador; voz sin transcripción ya no rompe el turno; concordancia de género en las preguntas; envío duplicado corregido |
| 11. Caducidad sin puertas cerradas | Completada | una sesión caducada rota a una nueva en vez de rechazar el turno; el cliente adopta la sesión devuelta; Reintentar reenvía; Hablar no se bloquea por un error; formato de audio real por navegador |
| 12. Nada se pierde en silencio | Completada | una respuesta corta ("mi mamá") ya deja recuerdo; si la IA no devuelve nada se usa lo dicho; el micrófono falla con un mensaje accionable y pasa a escritura en vez de fingir que escucha |
| 13. La voz no se inventa | Completada | sin transcripción no hay frase de relleno: el turno queda para revisión con `stt_sin_texto`, el audio se conserva y `/ella` pasa a escritura |

## Estado de verificación

Última verificación completa: tras la fase 13. Build, 113 pruebas de API y 31
ejecuciones E2E (1 omitida, el spec de capturas) ejecutadas de verdad.

- `npm run build`: shared, API y web compilan (Next 16.5.1 con Turbopack).
- `npm test`: 113 pruebas en 28 archivos, todas pasan. `conversacion-a-recuerdo.test.ts`
  cubre el hueco que dejaba la conversación sin archivo y `sesion-caducada.test.ts`
  fija que caducar rota la sesión en vez de rechazar el turno. `transcriptor-demo.test.ts`
  fija que el modo demo usa el texto del navegador y nunca inventa uno.
- `npm run test:e2e`: 31 ejecuciones pasan y 1 se omite (el spec de capturas). Incluye axe, seguridad, service worker y los tres tamaños de `/ella`.
- `npm run config:validate`: configuración y entorno válidos.
- `npm audit`: 6 avisos, todos en `vitest`/`vite` (herramientas de prueba, no se despliegan).
- CSP con nonce: comprobada sobre el HTML servido, no solo sobre la cabecera. Todas las etiquetas `<script>` llevan el nonce de la respuesta (`apps/web/e2e/seguridad.spec.ts`).
- Origen de confianza detrás del proxy: comprobado con la API en `127.0.0.1:3001` y el navegador en `localhost:3000`. El proxy de Next conserva el anfitrión público, así que la acción del panel pasa; el mismo acceso con un `Origin` ajeno recibe `403`.
- `docker compose up --build`: **no verificado en este entorno** porque Docker no está disponible. El compose y los Dockerfiles están escritos y revisados estáticamente; la verificación se reproduce con los comandos del README. Las migraciones `20261209120000_capitulo_texto`, `20261210153000_auditoria` y `20261210160000_rol_lector` tampoco se han aplicado contra un PostgreSQL real.
- Proveedor real: `IA_PROVIDER=tokenharbor` verificado con una llamada de ida y vuelta (modelo `deepseek-v4.1-flash:free`); la cuenta no tiene saldo para modelos de pago.
- Service worker: verificado con el navegador, incluida la apertura de `/ella` sin red y la comprobación de que nada de `/api/` queda en la caché.
- Cookie de sesión: comprobada en Chromium a través del proxy de Next. La respuesta del login trae `HttpOnly`/`SameSite=Strict`, el panel funciona con la cookie sola y ni `document.cookie` ni `localStorage` contienen el token (`e2e/seguridad.spec.ts`).
- `COOKIE_SECURE`: por defecto activo en producción y apagado en desarrollo y pruebas (HTTP). Se puede forzar con la variable de entorno del mismo nombre.
- Roles y alta de cuentas: el `lector` se comprueba en Chromium (etiqueta «Solo lectura», controles ocultos y `403` de la API); el token de primer registro y el tope diario están cubiertos por Vitest (`registro-token.test.ts`, `tope-diario.test.ts`).
- Interfaz gráfica: verificada en Chromium a 390x844, 768x1024 y 1280x800 (E2E de `/ella` y del panel). **No** se ha probado en un teléfono físico ni en Safari; ver `docs/informe-arbitro.md`.
- Contadores de límites y de bloqueo de login: en memoria por defecto; con `CONTADORES_MODE=redis` se comparten entre instancias. Probado con un doble del cliente Redis, no contra un servidor Redis real.

## Traspaso: estado del trabajo (2026-12-10)

### Cerrado y subido a `main`

- **Fase 8.1 — axe y suite estable.** `accesibilidad.spec.ts` con 4 pruebas sobre `/ella`, `/admin/login`, `/admin`, `/admin/recuerdos`, `/admin/libro` y `/admin/ajustes`, sin violaciones graves ni críticas. Se corrigió el contraste AA del texto secundario y se estabilizó la suite en paralelo: `workers: 2`, copia temporal de `config/` con los límites de rate limit holgados y login por API en `helpers.ts`. El spec de virtualización ahora fija la persona de demostración, que era la causa de su intermitencia.
- **Fase 8.2 — service worker y PWA.** Precache de la shell pública, navegaciones a red primero, estáticos cache-first. Nada de `/api/` se cachea y el panel con sesión no se precachea. Registro solo en producción. El proyecto de Playwright `service-worker` es el único que no bloquea el service worker.
- **Fase 8.3 — blindaje anti-abuso.** CSP con nonce por petición (sin `unsafe-inline` para scripts), HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` y `Permissions-Policy` con el micrófono solo en `/ella`; límites por ruta para login, registro, turnos y subidas; bloqueo progresivo de login por cuenta y por IP; validación de `Origin`/`Referer` en lo que cambia estado; tope temprano por `content-length`; `404` uniforme para audio y fotos ajenos; `docs/amenazas.md`; ADR 014 y 015.

### Fase 9 — Sistema de diseño (cerrada y verificada)

- **Lenguaje visual.** Tokens nuevos en `globals.css` y `tailwind.config.ts`: papel alto, tinta tenue, línea fuerte, sombras en capas, curvas y escala fluida (`.t-hero`, `.t-titulo`, `.t-seccion`, `.eyebrow`, `.folio`). Superficies `.hoja`, `.hoja--alzada` y `.hoja--regla`; `Sello` para las iniciales; reglas de pelo en lugar de cajas repetidas. Atkinson Hyperlegible para lectura y Fraunces para titulares. Regla 8 intacta en `/ella`: 24 px de texto y 64 px de controles.
- **`/ella`.** Se eliminó la marca de agua que manchaba la pregunta cuando el pie crecía. Escribir ya no añade un panel debajo de los mandos: los sustituye, con `Enviar` como único acción primaria y `Volver a hablar` como secundario. Cabe entero a 390x844, con o sin teclado. `text-balance` evita el nombre huérfano.
- **Acceso.** La portada izquierda cambia los arcos que cruzaban el titular por una luz suave y un canto dorado; el titular baja a 4 líneas equilibradas. La marca es un círculo relleno que se invierte sobre el verde.
- **Panel y páginas.** Misma orilla izquierda en `/admin`, Recuerdos, Libro y Ajustes (comprobado en el DOM: 80 px en los cuatro). El panel reserva un hueco con borde discontinuo para «Lo que contó» y alinea las cifras. Libro gana una columna de margen con «Cómo se arma»; Ajustes gana un índice anclado de seis secciones. La ficha de portada dejó de repetir el mismo aviso.
- **Árbitro adversarial.** Cuatro rondas de capturas a 390x844 y 1280x800, revisadas buscando específicamente artefactos, desalineación, ritmo roto y jerarquía débil. Correcciones derivadas: degradados sin anillos grises, `min-height: 100dvh`, arcos fuera del texto, títulos partidos por palabra en la semilla y timeline sin filete suelto con un solo turno.
- **Accesibilidad.** El enlace de marca dejó el `aria-label` que no coincidía con su texto visible. `prefers-reduced-motion` ahora anula también los retardos de animación, y `accesibilidad.spec.ts` mide con movimiento reducido para no medir colores a media transición.

### Cerrado después de la fase 8 (pendiente local, ya verificado)

- **Auditoría del panel.** Tabla `registros_auditoria` (Prisma + repositorio en memoria), servicio de auditoría y `GET /api/v1/admin/auditoria` con cursor opaco. Se registran exportar, borrar, editar, otorgar o revocar, crear o revocar un enlace y cambiar la contraseña, con cuenta, IP, fecha y persona. El rastro sobrevive al borrado de la persona (sin clave foránea). Ajustes muestra la actividad. `test/auditoria.test.ts` (3 casos).
- **Caducidad de los enlaces de dispositivo.** `seguridad.enlaceDispositivoDias` (365 por defecto, `0` desactiva): `crearDispositivo` fija `expiresAt`, `autenticarDispositivo` lo rechaza caducado y Ajustes muestra la fecha. `test/dispositivo-caducidad.test.ts` (3 casos) y `e2e/admin.ajustes.spec.ts`.
- **Contadores compartidos.** Puerto `AlmacenContadores` con adaptador de memoria y de Redis; `CONTADORES_MODE=redis` los comparte entre instancias y los límites por minuto de `@fastify/rate-limit` usan el mismo cliente. `test/contadores-redis.test.ts` (4 casos con un doble del cliente; sin servidor Redis real).
- **Sesión en cookie `HttpOnly` (ADR 017).** El panel y el móvil usan cookies `HttpOnly` + `SameSite=Strict`; el enlace `?t=` se canjea una vez y desaparece de la URL; las fotos ya no lo llevan. Regla CSRF: una petición que cambia estado con cookie y sin `Origin` recibe `403`. La sesión se reemite en cada uso, así que caduca por inactividad (`JWT_TTL_HOURS`). `Bearer` sigue para clientes de API. `test/sesion-cookie.test.ts` (5 casos), `e2e/seguridad.spec.ts` (cookie sin token en el navegador) y `e2e/ella.flujos.spec.ts` (el `?t=` desaparece).
- **Acceso de solo lectura, alta de cuentas, primer registro y tope diario (ADR 018).** Rol `lector` que ve el panel y el libro pero no cambia nada, ni exporta, ni lee la auditoría (regla central en el gancho de autenticación). `GET/POST/DELETE /api/v1/admin/familiares` con contraseña temporal de un solo uso y guardas de borrado; migración `20261210160000_rol_lector`. `REGISTRO_TOKEN` obligatorio en producción para el alta de la primera familia. `sesion.maxTurnosPorDia` (0 por defecto) corta al llegar al tope del día. `test/familia-lector.test.ts` (2), `test/registro-token.test.ts` (2), `test/tope-diario.test.ts` (2) y `e2e/solo-lectura.spec.ts` (1).

### Cerrado después de la fase 12

- **El modo demo no inventa voces (fase 13).** Cuando el navegador no transcribía nada, `DemoTranscriptor` devolvía una frase de relleno que acababa en el archivo familiar como si la persona la hubiera contado. Ahora usa solo el texto del navegador; sin texto, el turno queda `requiere_revision` con `stt_sin_texto`, el audio se conserva para la familia y `/ella` pasa a escritura con un mensaje que lo explica. Los errores de dominio 4xx ya no se reintentan: repetir no puede arreglar que no llegara texto. `test/transcriptor-demo.test.ts` (3), `test/conversacion-a-recuerdo.test.ts` (audio conservado e intento único) y `e2e/ella.flujos.spec.ts` (pasa a escritura).

### Pendiente, en este orden

1. **Verificar el despliegue real (bloqueante).** Nadie ha ejecutado `docker compose up --build` ni aplicado las migraciones contra un PostgreSQL real. Es lo primero que hay que hacer antes de enseñar esto a una familia. Reproducción en el README (sección 12) y en `docs/informe-arbitro.md`.
2. **Segundo factor.** No hay 2FA. Decisión pendiente: para una familia con una sola cuenta compartida, un segundo factor añade una recuperación que puede dejar fuera a quien cuida.
3. **Permisos por persona.** El rol `lector` es de panel completo; si se acompaña a más de una familia en el mismo despliegue, no hay separación por persona acompañada.

### Cómo retomar

```bash
cd memoria-viva
git log --oneline -5
npm run build && npm test && npm run test:e2e
```

Con Docker disponible, empezar por el punto 1 del pendiente: `cp .env.example .env && docker compose up --build`.
