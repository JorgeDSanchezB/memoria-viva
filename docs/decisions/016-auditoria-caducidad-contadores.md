# ADR 016: auditoría, caducidad de enlaces y contadores compartidos

**Estado**: aceptada.

## Problema

El modelo de amenazas dejó tres cabos sueltos que no eran teóricos:

1. **Sin rastro de lo que hace la familia.** Cualquier cuenta podía exportar la
   historia completa, borrar recuerdos o revocar consentimientos sin que quedara
   constancia de quién lo hizo. Para el mal uso interno —el caso más delicado—
   no había ni una prueba que consultar.
2. **Enlaces de dispositivo eternos.** `crearDispositivo` los guardaba con
   `expiresAt: null`: una URL copiada del móvil servía para siempre, hasta que
   alguien se acordara de revocarla.
3. **Contadores por proceso.** Los límites por minuto y el bloqueo progresivo
   vivían en memoria. Con un contenedor bastaba, pero el día que se levantaran
   dos instancias, cada una contaría por su cuenta y el umbral efectivo se
   multiplicaría.

## Decisión

1. **Registro de auditoría en base de datos.** Modelo `RegistroAuditoria`
   (`registros_auditoria`) con cuenta familiar (id y correo, copiados en el
   momento), acción, entidad, persona, detalle, IP y fecha. Se escribe desde un
   `ServicioAuditoria` que **nunca revierte la acción auditada**: si el registro
   falla, el fallo va al log del servidor y la acción sigue. Se auditan: crear,
   editar y borrar persona; crear, editar, validar y borrar recuerdo; otorgar y
   revocar consentimiento; crear y revocar enlace; generar y exportar libro;
   exportar todos los datos; resolver alerta; cambiar contraseña.
2. **Sin clave foránea a `personas`.** Si el registro colgara de la persona con
   `onDelete: Cascade`, quien borra borraría también su propia prueba. El nombre
   se guarda en el detalle del borrado, que es lo único que queda cuando la
   persona ya no existe.
3. **Lectura paginada por cursor** en `GET /api/v1/admin/auditoria`, con filtro
   opcional por persona y fecha. El panel muestra las últimas 15 acciones en
   Ajustes, con la cuenta y la fecha.
4. **Caducidad del enlace de dispositivo** configurable en
   `seguridad.enlaceDispositivoDias` (365 por defecto; `0` la desactiva). Se
   calcula al crear el enlace, viaja en la respuesta, se guarda en
   `tokens_dispositivo.expires_at`, se rechaza al autenticar y se muestra en
   Ajustes. Revocar sigue funcionando antes de que caduque.
5. **Almacén de contadores con dos implementaciones.** El puerto
   `AlmacenContadores` (incrementar con ventana, bloquear, consultar bloqueo,
   limpiar) se implementa en memoria —por defecto, un solo proceso— y en Redis.
   `CONTADORES_MODE=redis` exige `REDIS_URL`; con él, el mismo cliente alimenta
   los límites de `@fastify/rate-limit` y el bloqueo progresivo de login. Si Redis
   falla, el bloqueo deja de contar y lo anota en el log, pero no deja a la
   familia fuera de su panel.

## Coste

- Una escritura extra por acción sensible. Son acciones humanas y poco
  frecuentes: no compite con la conversación.
- La tabla crece sin límite. Es intencionado (un registro que se puede borrar no
  sirve como prueba); si algún día molesta, se archiva por fecha, no se recorta
  desde el panel.
- `CONTADORES_MODE=redis` añade una dependencia de disponibilidad. Por eso el
  modo por defecto sigue siendo memoria y Redis es opt-in.
- La ruta de Redis está probada con un doble del cliente, no contra un servidor
  real en este entorno, igual que la cola BullMQ.

## Alternativa descartada

- **Auditoría en un fichero de log.** Se pierde al rotar, no se puede consultar
  desde el panel y no sobrevive a un redespliegue. La base de datos ya está ahí.
- **Registro con `onDelete: Cascade`.** Cómodo para el esquema, inútil para el
  propósito: el borrado de la persona habría borrado la prueba del borrado.
- **Caducidad fija en código.** Va contra la regla 1 del proyecto: el plazo es
  una decisión de negocio y vive en `config/limits.yaml`.
- **Redis obligatorio.** Habría hecho más frágil el despliegue de una sola
  instancia y habría dejado la suite sin poder ejecutarse sin servidor.

## Consecuencias

- `apps/api/test/auditoria.test.ts` (3 casos) comprueba que el registro guarda
  cuenta y persona, que sobrevive al borrado y que pagina con cursor.
- `apps/api/test/dispositivo-caducidad.test.ts` (3 casos) comprueba la fecha, el
  rechazo del enlace caducado y el `0` que desactiva la caducidad.
- `apps/api/test/contadores-redis.test.ts` (4 casos) comprueba claves, ventanas,
  bloqueo y que dos instancias comparten el contador.
- `e2e/admin.ajustes.spec.ts` comprueba en el navegador que el enlace muestra su
  caducidad y que la exportación aparece en la actividad.
- La migración `20261210153000_auditoria` crea la tabla. Como el resto, no se ha
  aplicado contra un PostgreSQL real en este entorno: sigue en la lista de
  verificación pendiente.
