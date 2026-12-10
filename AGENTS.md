# AGENTS.md

Guía operativa para agentes y personas que trabajan en Memoria Viva.

## Qué es

Memoria Viva es una web responsive para que una persona mayor reconstruya su historia de vida mediante entrevistas conversacionales con IA. La familia administra, cura, exporta y borra los datos desde `/admin`; la usuaria conversa desde `/ella` en su propio móvil, sin instalar nada.

## Comandos

```bash
npm install
npx playwright install chromium   # solo la primera vez
npm run build          # shared + api + web
npm test               # pruebas Vitest de la API
npm run test:e2e       # pruebas Playwright (conversación, panel, ajustes, libro, axe)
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
apps/api/src/adapters     DeepSeek, fake, STT, TTS, audio, cola, exportación, repositorios
apps/api/src/services     casos de uso
apps/api/src/http         rutas, esquemas, plugins, app
apps/api/prisma           esquema, migración y seed
apps/web/src/app          /ella y /admin
apps/web/e2e              pruebas Playwright
config                    límites, preguntas, tipos, alertas, esquema JSON
docs/decisions            ADR 001-012
docs/api                  OpenAPI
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

## Registro de fases

| Fase | Estado | Evidencia |
| --- | --- | --- |
| 1. Plan estratégico | Completada | README, ADR 001-012 |
| 2. Modelado de datos | Completada | `prisma/schema.prisma`, migración, JSON Schema |
| 3. Contratos API | Completada | `docs/api/openapi.yaml`, rutas y esquemas Zod |
| 4. Inserción extensibles | Completada | `RecuerdoFactory`, validador de esquema, pruebas |
| 5. Renderizado dinámico | Completada | `renderers.tsx`, lista virtual, pruebas E2E |
| 6. Código | Completada | build y pruebas ejecutadas |
| 7. Endurecimiento | Completada | audio multipart, onboarding, alertas externas, fotos, libro narrado, `/health`, OpenAPI y privacidad |
| 8. Deuda y seguridad | En curso | purga de audio, dependencias y E2E de Ajustes/Libro hechos; axe, service worker y blindaje anti-abuso pendientes (ver traspaso) |

## Estado de verificación

Última verificación completa: commit `9cbdb05`.

- `npm test`: 60 pruebas pasadas en ese commit. Después se añadieron las pruebas de retención y de respuesta del redactor: el código declara 68 casos en 17 archivos, **sin recuento ejecutado desde entonces**.
- `npm run test:e2e`: 10 pruebas pasadas en ese commit (390×844, 768×1024 y 1280×800). Hoy hay 15 casos declarados en 6 specs —el de viewports se repite en tres tamaños, así que son 17 ejecuciones—. Ajustes y Libro pasaron antes de commitearse; **la suite completa con axe y con el cambio de paralelismo no se ha vuelto a ejecutar**.
- `npm run build`: shared, API y web compilaban en `9cbdb05`. Tras el cambio de contraste y del helper de login **no se ha vuelto a compilar**.
- `npm run config:validate`: configuración y entorno válidos.
- `docker compose up --build`: **no verificado en este entorno** porque Docker no está disponible. El compose y los Dockerfiles están escritos y revisados estáticamente; la verificación se reproduce con los comandos del README. La migración `20261209120000_capitulo_texto` tampoco se ha aplicado contra un PostgreSQL real.
- Proveedor real: `IA_PROVIDER=tokenharbor` verificado con una llamada de ida y vuelta (modelo `deepseek-v4.1-flash:free`); la cuenta no tiene saldo para modelos de pago.
- `npm audit`: 6 avisos, todos en `vitest`/`vite` (herramientas de prueba, no se despliegan).

## Traspaso: trabajo en curso (2026-12-09)

### Hecho y subido a `main`

- **Purga automática de audio.** `retencion.audioDias` (365 por defecto) en `config/limits.yaml`; `ServicioRetencion` borra el audio caducado por lotes y conserva la transcripción. Corre en el worker al arrancar y cada 6 h, y por CLI con `audio:purge`. `0` desactiva la purga.
- **Dependencias.** Next 14.2.18 → 16.5.1 con React 19 (el parche de la rama 14 seguía con RCE crítico), Fastify 5.12, Zod 4.6.7, y subidas de aws-sdk, ajv, bullmq, yaml, tsx, vitest, playwright y postcss. BullMQ 5.81 ya no acepta una instancia de ioredis: se le pasan opciones derivadas de `REDIS_URL`.
- **E2E de Ajustes y Libro.** 4 pruebas: consentimiento, enlace de dispositivo, exportación JSON y borrado total con confirmación exacta; generación de libro, capítulos narrados y descarga de HTML y PDF. Las pruebas crean su propia persona y la borran al terminar.

### Sin commitear (en el árbol de trabajo)

Trabajo de **axe / accesibilidad**, a medias y sin verificar:

- `apps/web/e2e/accesibilidad.spec.ts` (nuevo): 4 pruebas con `AxeBuilder` sobre `/ella`, `/admin/login`, `/admin`, `/admin/recuerdos`, `/admin/libro` y `/admin/ajustes`. Solo falla con impacto `critical` o `serious` y vuelca selector, HTML y resumen del fallo.
- `@axe-core/playwright` añadido a devDependencies de `@memoria-viva/web`.
- `text-stone-500` → `text-stone-600` en `admin/page.tsx`, `admin/recuerdos/page.tsx`, `admin/libro/page.tsx`, `admin/ajustes/page.tsx`, `renderers.tsx` y `ListaRecuerdosVirtual.tsx`, para pasar el contraste AA del texto secundario.
- `apps/web/playwright.config.ts`: `workers: 2` (un solo proceso de API detrás) y una copia temporal de `config/` con `rateLimitLoginPerMin: 200` y `rateLimitGeneralPerMin: 5000`, porque las specs en paralelo agotaban el límite pensado para producción. El resto de límites queda igual.
- `apps/web/e2e/helpers.ts`: `loginAdmin` ya no rellena el formulario; hace `POST /api/v1/auth/login` y siembra el token con `addInitScript`. El login por interfaz competía con el rate limit y volvía las pruebas intermitentes.

**Riesgo de este estado:** hay cambios de UI y de infraestructura de pruebas sin compilar ni ejecutar. Antes de seguir, correr `npm run build`, `npm test` y `npm run test:e2e` y confirmar que las 17 ejecuciones pasan.

### Pendiente, en este orden

1. **Cerrar axe (fase 8.1).** Compilar, ejecutar la suite completa, corregir las violaciones serias que queden y hacer commit. Si alguna violación viene de un componente compartido, arreglarlo en el átomo y no en cada página.
2. **Service worker y PWA (fase 8.2).** No existe: hay `manifest` e iconos, pero nada de caché. Precache de la shell, `network-first` para datos, nunca cachear respuestas autenticadas del panel ni audio, y registro solo en producción.
3. **Blindaje anti-abuso (fase 8.3).** Es la parte que el usuario pidió expresamente y no se ha empezado:
   - CSP real: hoy `helmet` va con `contentSecurityPolicy: false`.
   - HSTS, `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy` (micrófono solo en `/ella`).
   - Límites por ruta además del global: login, registro, turnos y subidas.
   - Bloqueo progresivo de login por cuenta e IP, no solo el contador por minuto.
   - Validación de `Origin`/`Referer` en las rutas que mutan estado.
   - Topes de tamaño por endpoint y rechazo temprano de `content-length` absurdo.
   - Revisar el JWT en `localStorage` (hoy es el mayor riesgo XSS) y valorar cookie `httpOnly` + `SameSite`.
   - Proteger `/api/v1/audio/{ref}` y `/api/v1/fotos/...` contra enumeración y acceso cruzado entre personas.
   - `docs/amenazas.md` con el modelo de amenazas: hackers, trolls, usuario abusivo y familia con acceso legítimo pero mal uso.
4. **Riesgo abierto que no depende del código.** Nadie ha ejecutado `docker compose up --build` ni aplicado las migraciones contra un PostgreSQL real. Es lo primero que hay que hacer antes de enseñar esto a una familia.

### Cómo retomar

```bash
cd memoria-viva
git status                 # verá los cambios de axe sin commitear
npm run build && npm test && npm run test:e2e
```

Si la suite pasa, commitear axe y seguir con la fase 8.2.
