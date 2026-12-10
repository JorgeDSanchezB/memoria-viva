# Decisiones de arquitectura

Cada ADR sigue la estructura: problema, decisión, coste, alternativa descartada y consecuencias.

| ADR | Tema |
| --- | --- |
| [001](001-sql-vs-nosql.md) | SQL frente a NoSQL |
| [002](002-jsonb-vs-eav-vs-tablas.md) | JSONB frente a EAV y tablas por atributo |
| [003](003-hexagonal-parcial-vs-capas.md) | Hexagonal parcial frente a capas clásicas |
| [004](004-web-responsive-unica.md) | Web responsive única frente a app nativa o builds separados |
| [005](005-modo-propio-y-acompanado.md) | Modo propio por defecto y modo acompañado como fallback |
| [006](006-stt-local-vs-api.md) | STT local frente a API de terceros |
| [007](007-piper-vs-webspeech.md) | Piper frente a Web Speech API |
| [008](008-que-se-envia-a-deepseek.md) | Qué se envía a DeepSeek y qué no |
| [009](009-reintentos-y-cuarentena.md) | Reintentos, backoff y cuarentena |
| [010](010-cambio-de-modelo-o-precio.md) | Cambios de modelo o precio en el proveedor |
| [011](011-extension-atributos-y-tipos.md) | Extensión de atributos y tipos de recuerdo |
| [012](012-paginacion-cursor.md) | Paginación por cursor y virtualización |
| [013](013-pruebas-sin-docker.md) | Pruebas de integración sin Docker en este entorno |
| [014](014-blindaje-antiabuso.md) | Blindaje anti-abuso: CSP con nonce, límites por ruta y bloqueo de login |
| [015](015-jwt-en-localstorage.md) | El JWT del panel sigue en `localStorage`, con CSP y sin puntos de inyección (sustituida por el 017) |
| [016](016-auditoria-caducidad-contadores.md) | Auditoría del panel, caducidad de enlaces y contadores compartidos |
| [017](017-sesion-en-cookie-httponly.md) | La sesión del panel vive en una cookie `HttpOnly`, con canje del enlace y CSRF por origen |
| [018](018-lector-registro-y-tope-diario.md) | Acceso de solo lectura, token de primer registro y tope diario por persona |
