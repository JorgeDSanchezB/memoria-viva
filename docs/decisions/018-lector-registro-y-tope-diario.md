# ADR 018: acceso de solo lectura, primer registro y tope diario

**Estado**: aceptada.

## Problema

Quedaban tres huecos del modelo de amenazas que no eran teóricos:

1. **No había forma de dar acceso de solo lectura.** Solo existían `admin` y
   `editor`, y ninguna pantalla para crear otra cuenta: compartir el panel
   significaba compartir la contraseña de administración, con permiso para
   exportar y borrar todo.
2. **El alta de la primera familia estaba abierta.** Hasta que existe una cuenta,
   cualquiera que llegue antes puede reclamarla. Con la API publicada antes del
   primer arranque, ese hueco es real.
3. **No había tope diario por persona.** El tope por sesión (`maxTurnos: 120`) se
   reinicia abriendo otra sesión, así que un dispositivo podía encadenar
   conversaciones sin límite.

## Decisión

1. **Tercer rol `lector`.** Ve el panel, los recuerdos y el libro; no cambia
   nada, no exporta y no ve el registro de auditoría. La regla vive en un solo
   sitio: el gancho de autenticación rechaza con `403` cualquier método que no
   sea de lectura bajo `/api/v1/admin/`. Las rutas de `/api/v1/auth/` (cambiar la
   propia contraseña, cerrar sesión) quedan fuera a propósito. Exportaciones y
   auditoría usan `exigirAccesoCompleto`.
2. **Gestión de cuentas desde el panel.** `GET/POST/DELETE
   /api/v1/admin/familiares`: alta con contraseña temporal aleatoria que se
   muestra una sola vez, y retirada de acceso con dos guardas (nadie se quita su
   propio acceso; no se puede borrar al último administrador). Todo queda
   auditado.
3. **Token de primer registro.** `REGISTRO_TOKEN` (16 caracteres mínimo) y la
   cabecera `x-registro-token`, comparada en tiempo constante. En producción el
   arranque se niega sin él: es preferible un error de configuración a una cuenta
   reclamada por un desconocido. Una vez existe la familia, el alta se cierra
   sola, así que el token solo protege la primera ventana.
4. **Tope diario configurable.** `sesion.maxTurnosPorDia` (0 = sin tope, el valor
   por defecto) cuenta las respuestas de la persona en todas sus sesiones desde
   medianoche y responde `409 limite_turnos_diario` con un mensaje amable. Solo
   cuenta `rol = usuaria`, no las preguntas de la IA.

## Coste

- La contraseña temporal se enseña una sola vez; si se pierde, hay que quitar el
  acceso y volver a crearlo. Sin infraestructura de correo, es la opción honesta.
- El rol es grueso: un `lector` ve a todas las personas, igual que un `editor`.
  Los permisos por persona siguen fuera (ver `docs/amenazas.md`, perfil 3).
- Un `lector` puede llamar a `GET /api/v1/admin/familiares`: ve quién más tiene
  acceso. Es información de la propia familia, no de la persona entrevistada.
- El tope diario añade una consulta de conteo por turno. Está indexada por
  `(sesion_id, created_at)` y activa solo si se configura.
- La migración `20261210160000_rol_lector` (`ALTER TYPE … ADD VALUE`) no se ha
  aplicado contra PostgreSQL real en este entorno.

## Alternativa descartada

- **Permisos por persona y por acción.** Es lo correcto para un equipo; para una
  familia con dos o tres cuentas, una tabla de permisos es más superficie de
  error que protección. Si algún día hace falta, se añade sin romper el rol.
- **Invitaciones por correo.** Exigiría un proveedor de correo y una página de
  aceptación; hoy no hay ninguno de los dos y no es el problema a resolver.
- **Tope diario encendido por defecto.** La conversación con una persona mayor no
  debe cortarse por una regla pensada para el abuso: primero se mide, y el
  interruptor está en `config/limits.yaml`.

## Consecuencias

- `apps/api/test/familia-lector.test.ts` (2 casos): alta de lector, lectura
  permitida, escritura y exportación rechazadas, y las guardas de borrado.
- `apps/api/test/registro-token.test.ts` (2 casos): sin token `403`, con token
  correcto `201`, y el arranque de producción sin `REGISTRO_TOKEN` falla.
- `apps/api/test/tope-diario.test.ts` (2 casos): el tope corta al tercer turno y
  con `0` no limita.
- `e2e/solo-lectura.spec.ts` (1 caso): en Chromium, el lector ve el panel con la
  etiqueta «Solo lectura», no ve los controles de cambio y la API le responde
  `403`.