# Memoria Viva

Aplicación web que acompaña a una persona mayor en la reconstrucción de su historia de vida mediante entrevistas conversacionales guiadas por IA, y convierte esas conversaciones en un libro de recuerdos digital exportable a HTML y PDF.

La usuaria final conversa por voz en `/ella`, en su propio smartphone, sin instalar nada. La familia administra, cura, exporta y borra desde `/admin`.

## Arranque en tres comandos

```bash
cp .env.example .env
docker compose up --build
```

Abre:

- Conversación: <http://localhost:3000/ella?t=demo-dispositivo-madre-2026>
- Panel de familia: <http://localhost:3000/admin/login>
  - Correo: `familia@memoriaviva.local`
  - Contraseña: `familiar-demo-2026`

El arranque por defecto es `IA_MODE=demo`: usa `FakeDeepSeekEntrevistador`, no necesita clave de DeepSeek ni red. La UI muestra el aviso «Modo demo».

## Qué incluye

- Backend Node.js 20 + TypeScript + Fastify + Prisma + PostgreSQL 16.
- Frontend Next.js 14 + React 18 + Tailwind, una sola web responsive (`/ella` y `/admin`).
- Cola BullMQ sobre Redis para transcripción, respuesta de IA y generación de capítulos.
- Audio en almacenamiento local o compatible con S3 (MinIO).
- STT local con faster-whisper, Web Speech API o modo demo; TTS con Web Speech API o Piper.
- Esquema de atributos JSONB versionado (`config/esquema-recuerdos.v1.json`).
- Banco de 45 preguntas en `config/preguntas.yaml`, validado al arrancar.
- Migraciones Prisma versionadas y seed de demostración claramente identificado.
- Pruebas Vitest (41) y Playwright (10 E2E) sin red ni credenciales reales.
- Documentación de decisiones en `docs/decisions/` y contrato OpenAPI en `docs/api/openapi.yaml`.

## Desarrollo local

```bash
npm install
npm run build
npm test
npm run test:e2e
```

`npm run test:e2e` arranca la API en modo memoria con 5.000 recuerdos de demostración y la web compilada; no necesita Docker, Redis ni PostgreSQL.

Para ejecutar la API sin Docker:

```bash
cd apps/api
IA_MODE=demo REPO_MODE=memoria QUEUE_MODE=memoria \
JWT_SECRET=clave-de-desarrollo-1234567890 \
CONFIG_DIR=../../config \
npx tsx src/server.ts
```

## Contrato de la API

Resumen:

- `POST /api/v1/auth/login`
- `GET /api/v1/ella/config`
- `GET|POST /api/v1/ella/sesiones`
- `GET|POST /api/v1/ella/sesiones/:id/turnos`
- `POST /api/v1/ella/sesiones/:id/cerrar`
- `GET|POST /api/v1/admin/personas`
- `GET|POST /api/v1/admin/personas/:id/recuerdos`
- `PATCH /api/v1/admin/recuerdos/:id`
- `POST /api/v1/admin/recuerdos/:id/validar`
- `POST /api/v1/admin/personas/:id/consentimientos`
- `POST /api/v1/admin/consentimientos/:id/revocar`
- `POST /api/v1/admin/personas/:id/dispositivos`
- `POST /api/v1/admin/personas/:id/libro/generar`
- `GET /api/v1/admin/personas/:id/libro/exportacion?formato=html|pdf`
- `GET /api/v1/admin/personas/:id/exportacion`
- `DELETE /api/v1/admin/personas/:id`

Todos los listados aceptan `?limit=` y `?cursor=`. El cursor es opaco (base64url de `createdAt|id`), nunca offset. Los errores usan `application/problem+json` (RFC 7807). El detalle completo está en `docs/api/openapi.yaml`.

## Guía de operación para la familia

### 1. Primer inicio

1. Entra en `/admin/login` con las credenciales de demostración.
2. En **Ajustes**, comprueba que la persona y el consentimiento están creados.
3. Pulsa **Crear enlace**. Se muestra una sola vez; guárdalo.
4. Envía el enlace al móvil de tu familiar. Al abrirlo verá la conversación directamente, sin registro ni instalación.
5. Si quiere instalarla, el navegador ofrece «Añadir a pantalla de inicio»; es opcional.

### 2. Consentimiento

El consentimiento es explícito, versionado y revocable. Se registra quién lo otorga y cuándo.

- **Otorgar**: activa la conversación con IA, el almacenamiento de audio y la exportación familiar.
- **Revocar**: bloquea de inmediato nuevas sesiones y nuevos turnos. La conversación y el audio ya guardados se conservan hasta que la familia los borre.
- El panel muestra el historial de versiones y el motivo de revocación.

### 3. Conversación

- La madre abre `/ella` en su móvil con el enlace.
- Pulsa **Hablar** y responde con su voz. La pregunta se lee en voz alta y puede repetirse.
- Si el reconocimiento de voz no está disponible, **Escribir** permite responder con el teclado.
- **Acompañar** activa el modo acompañado: el familiar abre la web en su dispositivo, se lo pasa a la madre y, al terminar, pulsa **Devolver**. Es un fallback, no el flujo principal.
- **Cerrar** termina la sesión. Si la IA detecta señales de angustia, ofrece **Cerrar y descansar** y avisa al familiar en el panel.
- En modo demo no se envía nada a Internet.

### 4. Revisar y curar

- **Recuerdos** lista todos los recuerdos con virtualización y filtros por estado y tipo.
- Un recuerdo con datos inválidos queda **Para revisar**: no se descarta, se guarda en cuarentena y queda fuera de los capítulos.
- Abre el recuerdo, corrige los campos y pulsa **Validar**.
- Puedes añadir recuerdos a mano con el formulario. El tipo y los campos se validan contra el esquema configurado.

### 5. Libro y exportación

- **Libro → Generar libro** agrupa los recuerdos validados por etapa de vida y crea capítulos.
- **Exportar HTML** o **Exportar PDF** descarga el libro.
- **Ajustes → Exportar todo (JSON)** descarga persona, consentimientos, sesiones, turnos, recuerdos, capítulos, libros y alertas. Los audios se incluyen como referencias accessibles con autorización.

### 6. Borrado completo

1. En **Ajustes**, escribe exactamente `BORRAR` seguido del nombre de la persona.
2. Pulsa **Borrar todos los datos**.
3. Se borra el audio, los turnos, las sesiones, los recuerdos, los capítulos, los libros, las alertas, los consentimientos, los dispositivos y la persona. Si el audio no se puede borrar, la operación se detiene y no se borran los datos para no dejar huérfanos.

### 7. Avisar de las alertas

`ALERTAS_NOTIFICACION` acepta:

- `log` (por defecto): la alerta se escribe en los logs del servidor.
- `webhook`: además se envía un `POST` JSON a `ALERTAS_WEBHOOK_URL`, con `ALERTAS_WEBHOOK_TOKEN` como `Bearer` si está definido. Sirve para Slack, Discord, un automatizador o la puerta de entrada de un correo.
- `ninguno`: solo se guarda en el panel.

Si el webhook falla, la alerta queda guardada y visible en el panel; el fallo se registra y la conversación no se interrumpe.

### 8. Cambiar a DeepSeek real

1. Copia `.env.example` a `.env`.
2. Configura `IA_MODE=real`, `IA_PROVIDER=deepseek`, `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL` y `DEEPSEEK_BASE_URL`.
3. Reinicia: `docker compose up -d --build`.

`DEEPSEEK_MODEL` debe contener el identificador exacto del modelo disponible en la cuenta (por ejemplo `deepseek-chat` o el nombre que corresponda a la versión contratada). El nombre exacto lo fija quien despliega; la aplicación no inventa uno.

El audio bruto nunca se envía a DeepSeek. Solo se envía texto transcripto y el contexto mínimo de la conversación, y solo con consentimiento activo. Los atributos marcados como sensibles (`x-sensible`, por ejemplo notas privadas) se excluyen del prompt.

### 9. Retención del audio

El audio bruto se borra solo pasados `retencion.audioDias` (365 por defecto), conservando la transcripción. El worker lo ejecuta al arrancar y cada 6 horas. Para lanzarlo a mano:

```bash
npm run audio:purge -w @memoria-viva-api
```

Con `retencion.audioDias: 0` la purga queda desactivada.

### 10. Copias de seguridad

- PostgreSQL: usa `pg_dump` del servicio `db`.
- Audio: copia el volumen `audio-local` o el bucket S3 `memoria-viva-audio`.
- Redis: la cola es reconstruible; no contiene datos de negocio.

### 11. Seguridad y bloqueo de abuso

Las cabeceras (CSP con nonce, HSTS, `X-Content-Type-Options`, `Referrer-Policy` y
`Permissions-Policy`), los límites por ruta y el bloqueo de inicio de sesión se
configuran en `config/limits.yaml`, dentro de `seguridad`. El modelo de amenazas
completo está en `docs/amenazas.md`.

- Tras `seguridad.loginIntentosFallidos` fallos seguidos, la cuenta y la IP
  quedan bloqueadas `seguridad.loginBloqueoMs` (15 minutos por defecto). Con `0`
  el bloqueo progresivo se desactiva.
- Las peticiones del panel que cambian estado con un `Origin` o `Referer` ajenos
  reciben `403`. Si la web y la API viven en hosts distintos detrás de un proxy
  que no conserve el anfitrión, añade el dominio público a
  `seguridad.origenesPermitidos`.
- La sesión del panel y la del móvil viajan en cookies `HttpOnly` +
  `SameSite=Strict`: el navegador no guarda ningún token y otro sitio no recibe
  la cookie. Una petición que cambia estado con cookie y sin `Origin` se rechaza
  con `403`. La sesión caduca por inactividad (`JWT_TTL_HOURS`, 12 horas) porque
  se reemite en cada uso. `COOKIE_SECURE=false` solo para desarrollo por HTTP:
  en producción el `Secure` va activo (ADR 017).
- Las páginas se renderizan por petición para que cada script lleve el nonce de
  la CSP. Es intencionado y está explicado en el ADR 014.
- Los enlaces de dispositivo (`/ella?t=…`) caducan a los
  `seguridad.enlaceDispositivoDias` días (365 por defecto; `0` los deja sin
  caducidad) y se canjean al abrirlos por la cookie del móvil, que sale de la
  barra de direcciones. La fecha se ve en Ajustes.
- Ajustes muestra el **registro de actividad**: quién exportó, borró o cambió
  qué y cuándo. Se guarda también cuando se borra la persona.
- Con una sola instancia de API los contadores de límites y bloqueo viven en
  memoria. Con varias, pon `CONTADORES_MODE=redis` y `REDIS_URL` para que todas
  cuenten lo mismo (ver ADR 016).
- El acceso se reparte por cuentas. En **Ajustes → Personas con acceso** se crea
  otra cuenta con una contraseña temporal que se muestra una sola vez. El rol
  «Solo lectura» ve el panel y el libro, pero no cambia nada, no exporta y no ve
  la auditoría (ADR 018).
- El alta de la primera familia exige `REGISTRO_TOKEN` (cabecera
  `x-registro-token`). En producción el arranque se niega sin él: sin token,
  quien llegue antes a una API recién publicada puede reclamar la cuenta.
- El tope diario por persona (`sesion.maxTurnosPorDia`) viene apagado (`0`). Si
  aparece abuso, se enciende en `config/limits.yaml`.

### 12. Antes de enseñarlo a la familia

Checklist mínimo de un despliegue real:

1. `NODE_ENV=production` en `.env`. Activa las guardas: rechaza las credenciales
   de demostración, exige `REGISTRO_TOKEN` y pone `Secure` en la cookie.
2. `JWT_SECRET` aleatorio de 32 caracteres o más y `REGISTRO_TOKEN` propio.
3. `ADMIN_DEMO_PASSWORD` y `DEVICE_DEMO_TOKEN` distintos de los de ejemplo (si
   usas el seed de demostración; en producción con `IA_MODE=real` no se siembra).
4. HTTPS delante de la web: la cookie de sesión va con `Secure` y el proxy debe
   conservar el anfitrión público.
5. Registrar a la familia con el token **antes** de publicar el servicio, y no
   publicarlo hasta haber ejecutado `docker compose up --build` y las
   migraciones contra el PostgreSQL real.
6. `npm run config:validate` y una conversación de prueba de punta a punta,
   incluida la apertura del enlace del móvil en un teléfono real.

## Solución de problemas

- **No se oye la voz**: el navegador debe permitir reproducción y el dispositivo debe tener voces en español. **Repetir** vuelve a leer la pregunta.
- **No funciona el micrófono**: usa **Escribir**. El reconocimiento de voz depende del navegador (Chrome/Edge/Safari modernos).
- **El turno queda en «Para revisar»**: la IA no respondió o devolvió contenido inválido. La respuesta de la usuaria está guardada; pulsa **Validar** tras revisar o reintenta la conversación.
- **429 Too Many Requests**: se ha superado un límite de `config/limits.yaml`, o la cuenta o la IP están bloqueadas por fallos de inicio de sesión seguidos. La respuesta trae `Retry-After` en segundos.
- **403 al guardar desde el panel**: el origen de la petición no es de confianza.
  Comprueba que entras por el dominio correcto; si la web y la API están en hosts
  distintos, añade el dominio a `seguridad.origenesPermitidos` en
  `config/limits.yaml`.
- **El panel te devuelve al acceso**: la sesión caducó por inactividad
  (`JWT_TTL_HOURS`) o la cookie no se está guardando. Si sirves por HTTP en
  local, pon `COOKIE_SECURE=false`.
- **Modo demo**: es el comportamiento esperado sin credenciales. El aviso «Modo demo» siempre está visible.

## Estructura

```text
apps/api        backend Fastify, Prisma, worker, pruebas
apps/web        frontend Next.js, panel y vista de conversación, E2E
packages/shared contratos Zod y tipos compartidos
config          límites, preguntas, tipos, alertas y esquema JSON
docs/decisions  decisiones de arquitectura (ADR)
docs/api        contrato OpenAPI
docs/amenazas.md modelo de amenazas y cabos sueltos conocidos
```

## Convenciones

- Código e identificadores en inglés; términos de dominio y textos visibles en castellano.
- Los límites, preguntas, tipos, etiquetas y voces viven en `config/`, no en el código.
- Los puertos (`EntrevistadorIA`, `Transcriptor`, `SintetizadorVoz`, `CanalConversacion`) se implementan con adaptadores; el núcleo no importa un proveedor.
- Ninguna prueba usa red, credenciales reales ni Docker.
