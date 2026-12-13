# Informe del árbitro

Este informe recoge la auditoría adversarial realizada sobre el entregable. El árbitro no participó en la construcción y buscó activamente fallos de contrato, accesibilidad, privacidad y escalabilidad.

## Rondas del loop

El loop hizo **4 rondas**. Cada rechazo devolvió el trabajo a la fase correspondiente.

### Ronda 1 — construcción del backend

**Rechazado**: el proyecto no compilaba.

- Errores de rutas relativas en adaptadores y plugins.
- `Ajv2020` y `ioredis` importados con una firma que no era construible.
- Prisma devolvía `string` donde el dominio exigía uniones literales.
- JSON de `alcance`, `atributos` y `erroresValidacion` sin convertir al tipo de dominio.
- `src/seed-demo.ts` fuera de `rootDir`.

**Corregido**: rutas corregidas, enums de Prisma para todos los estados, conversores explícitos de JSON, `seed-demo` movido a `src/`, y compilación completa verificada con `npm run build`.

### Ronda 2 — pruebas de la API

**Rechazado**: 15 pruebas fallaban.

- `PORT=0` no superaba la validación de entorno.
- La fábrica devolvía un mensaje genérico y no permitía comprobar el motivo de seguridad.
- Los reintentos con backoff real (1+2+4+8 s) hacían expirar las pruebas.
- Variables duplicadas y referencias a `app` fuera de alcance.
- El DTO de turno no exponía `intentos` ni `errorCodigo`.

**Corregido**: puerto de prueba válido, mensajes de seguridad detallados, configuración de backoff corto para pruebas, DTO ampliado y 41 pruebas pasando.

### Ronda 3 — E2E

**Rechazado**: 3 pruebas fallaban.

- Expresión regular mal formada en el cálculo de contraste.
- Carrera en el login: se validaba un titular presente también en la pantalla de login.
- La lista muestra «50 recuerdos cargados», no «5000»; el total no viaja en la página.
- El renderizador de receta duplicaba «Ingredientes» y «Pasos» porque el genérico también los pintaba.

**Corregido**: regex, espera de un elemento exclusivo del panel, expectativas de paginación y parámetro `omitir` en el renderizador genérico. 10 E2E pasando.

### Ronda 4 — auditoría de requisitios

**Rechazado**: el árbitro encontró huecos funcionales.

- El consentimiento no registraba quién lo otorgaba ni quién lo revocaba.
- El panel no mostraba los turnos de la sesión, por lo que el modo acompañado no era verificable de un vistazo.
- El renderizador de `receta` no tenía prueba E2E.
- No se probaba el fallo de transcripción con audio conservado.
- No se probaba la exportación PDF.
- No había confirmación de cierre ni estado vacío en la lista.
- El nombre de la usuaria se truncaba en 390 px.

**Corregido**: campos `otorgadoPor`/`revocadoPor` y migración regenerada; tarjeta de últimos turnos; E2E de receta; prueba de fallo de STT; prueba de PDF; confirmación de cierre; estado vacío; cabecera apilada.

## Puntos del listón verificados

| Punto | Evidencia |
| --- | --- |
| Atributo `lugar` solo con configuración, visible en panel y exportación | `test/extensibilidad-atributo.test.ts` (esquema temporal, API, HTML y PDF) y `e2e/admin.recuerdos.spec.ts` (panel) |
| Tipo `receta` solo con configuración y renderizador; renderiza, pagina y exporta | `test/tipo-receta.test.ts` (configuración, paginación y HTML) y `e2e/admin.recuerdos.spec.ts` (renderizador) |
| 5.000 recuerdos, primera página estable, cursor opaco, sin `SELECT *`, virtualización | `test/paginacion.test.ts` (5.000, 50 páginas, cursor, auditoría estática) y `e2e/admin.recuerdos.spec.ts` (menos de 50 filas renderizadas) |
| Fallo del adaptador de IA sin romper la app | `test/ia-fallos.test.ts` (turno guardado, transcripción conservada, 3 intentos, `requiere_revision`, recuperación) y E2E de mensaje claro |
| Cambio de proveedor solo con adaptador y variable | `test/proveedor.test.ts` (segundo proveedor, texto distinto) y auditoría estática de imports |
| `/ella` en tres viewports con 24 px, 64 px, AA y un primario | `e2e/ella.viewports.spec.ts` (390×844, 768×1024, 1280×800) |
| Una sola web responsive, sin user-agent | `e2e/ella.viewports.spec.ts` (misma URL en tres tamaños) y auditoría estática |
| Modo acompañado y flujo propio | `e2e/ella.flujos.spec.ts` (ambos flujos) |
| Cero preguntas hardcodeadas | `config/preguntas.yaml` (45 preguntas), validación al arranque y prueba de etapa inválida |
| Límites configurados y validados | `config/limits.yaml`, `src/config/limits.ts`, `test/config.test.ts` |
| Consentimiento explícito, revocable y auditado | `test/consentimiento.test.ts` (bloqueo, exportación, borrado) y campos de auditoría |
| Sin placeholders ni TODO | auditoría estática del repositorio |
| ADRs con problema/coste/alternativa | `docs/decisions/001` a `018` |
| Blindaje anti-abuso: CSP con nonce, cabeceras, límites por ruta, bloqueo progresivo de login, origen de confianza y topes de tamaño | `test/blindaje.test.ts` (10 casos) y `e2e/seguridad.spec.ts` (2 casos) |
| Service worker y PWA: precache de la shell, sin cachear la API y sin red sigue abriéndose | `e2e/service-worker.spec.ts` (2 casos) |
| Trazabilidad del panel: quién exportó, borró o cambió qué, con rastro que sobrevive al borrado | `test/auditoria.test.ts` (3 casos) y `e2e/admin.ajustes.spec.ts` (actividad visible) |
| Enlaces de dispositivo con caducidad y fecha visible en Ajustes | `test/dispositivo-caducidad.test.ts` (3 casos) y `e2e/admin.ajustes.spec.ts` |
| Sesión en cookie `HttpOnly` con CSRF por origen y caducidad por inactividad | `test/sesion-cookie.test.ts` (5 casos), `e2e/seguridad.spec.ts` y `e2e/ella.flujos.spec.ts` |
| Acceso de solo lectura, alta de cuentas con contraseña temporal, token de primer registro y tope diario opcional | `test/familia-lector.test.ts`, `test/registro-token.test.ts`, `test/tope-diario.test.ts` y `e2e/solo-lectura.spec.ts` |
| Límites y bloqueo de login compartidos entre instancias con Redis | `test/contadores-redis.test.ts` (4 casos, con doble del cliente) |
| La voz que no llega no se inventa: audio conservado, turno para revisión y salida por escritura | `test/transcriptor-demo.test.ts` (3 casos), `test/conversacion-a-recuerdo.test.ts` y `e2e/ella.flujos.spec.ts` |

## Puntos no verificados y cómo reproducirlos

| Punto | Motivo | Reproducción |
| --- | --- | --- |
| `docker compose up --build` | Docker no está instalado en este entorno | Copiar `.env.example` a `.env` y ejecutar `docker compose up --build`; abrir `http://localhost:3000` |
| Migración y repositorios Prisma sobre PostgreSQL 16 | No hay Docker ni PostgreSQL local | Con Docker: `docker compose up -d db`, `DATABASE_URL=... npx prisma migrate deploy` y ejecutar las pruebas de integración |
| Testcontainers | No hay Docker | En CI con Docker, levantar PostgreSQL y ejecutar la suite contra `REPO_MODE=prisma` |
| Llamada real a DeepSeek | No se usan credenciales ni red en las pruebas | Configurar `IA_MODE=real`, `IA_PROVIDER=deepseek` y la clave; ejecutar una conversación |
| faster-whisper y Piper | Los servicios no están instalados en este entorno | Desplegar los servicios locales y configurar `STT_MODE=whisper`, `TTS_MODE=piper` |
| MinIO/S3 | No hay MinIO en este entorno | `docker compose up minio`, `AUDIO_STORAGE=s3` y comprobar la subida y descarga de audio |
| Servidor Redis real (contadores y cola) | No hay Redis en este entorno | `docker compose up redis`, `CONTADORES_MODE=redis` y repetir `test/blindaje.test.ts` contra la API levantada |
| WhatsApp y llamada telefónica | No son MVP y requieren verificación de número y plantillas aprobadas | Implementar los adaptadores del puerto `CanalConversacion` cuando existan credenciales |
| Dispositivos físicos | Solo se probaron viewports en Chromium | Abrir `/ella` en un smartphone real con Chrome/Safari y repetir las comprobaciones de voz |

## Conclusión

El entregable cumple el listón en las partes verificables sin Docker: arquitectura, contratos, extensibilidad, paginación, tolerancia a fallos, accesibilidad responsive, consentimiento y borrado. La ejecución real de PostgreSQL, Docker, DeepSeek y los servicios de voz queda marcada como no verificada, no como superada.
