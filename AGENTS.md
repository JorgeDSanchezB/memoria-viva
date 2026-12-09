# AGENTS.md

Guía operativa para agentes y personas que trabajan en Memoria Viva.

## Qué es

Memoria Viva es una web responsive para que una persona mayor reconstruya su historia de vida mediante entrevistas conversacionales con IA. La familia administra, cura, exporta y borra los datos desde `/admin`; la usuaria conversa desde `/ella` en su propio móvil, sin instalar nada.

## Comandos

```bash
npm install
npm run build          # shared + api + web
npm test               # 60 pruebas Vitest de la API
npm run test:e2e       # 10 pruebas Playwright en tres viewports
npm run config:validate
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

## Estado de verificación

- `npm test`: 60 pruebas pasadas (16 archivos).
- `npm run test:e2e`: 10 pruebas pasadas en 390×844, 768×1024 y 1280×800.
- `npm run build`: shared, API y web compilan.
- `npm run config:validate`: configuración y entorno válidos.
- `docker compose up --build`: **no verificado en este entorno** porque Docker no está disponible. El compose y los Dockerfiles están escritos y revisados estáticamente; la verificación se reproduce con los comandos del README. La migración `20261209120000_capitulo_texto` tampoco se ha aplicado contra un PostgreSQL real.
- Proveedor real: `IA_PROVIDER=tokenharbor` verificado con una llamada de ida y vuelta (modelo `deepseek-v4.1-flash:free`); la cuenta no tiene saldo para modelos de pago.
