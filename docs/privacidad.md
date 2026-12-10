# Privacidad y tratamiento de datos — Memoria Viva

> Documento de trabajo. Describe qué hace el software con los datos y qué
> decisiones debe tomar quien lo despliegue. **No es asesoramiento jurídico**:
> antes de usar Memoria Viva con una familia real, quien despliega debe
> revisarlo con un profesional y adaptarlo a su jurisdicción (RGPD en la UE,
> Ley 1581 en Colombia, LFPDPPP en México, Ley 25.326 en Argentina, etc.).

## 1. Qué datos se tratan

| Dato | Origen | Sensibilidad |
|---|---|---|
| Nombre y fecha de nacimiento de la persona mayor | Alta en el panel | Identificativo |
| Voz y audio de las respuestas | Micrófono del dispositivo | **Dato sensible** |
| Transcripción de la conversación | STT local o del navegador | **Dato sensible** |
| Recuerdos escritos (historias, personas, lugares) | Conversación o alta manual | **Dato sensible** |
| Fotos de los recuerdos | Subida por la familia | **Dato sensible** |
| Correo y contraseña (hash scrypt) del familiar | Registro | Identificativo |
| Alertas de bienestar | Detector de angustia | **Dato sensible** |
| Metadatos técnicos (fechas, sesiones, estados) | Uso del sistema | Identificativo |

Los datos de salud, creencias, origen y vida familiar que aparecen en una
historia de vida son categorías especiales. El sistema está diseñado para
tratarlos con el mínimo alcance posible, pero el tratamiento sigue siendo de
categoría especial y exige base legal explícita.

## 2. Para qué se usan

1. Sostener la conversación y generar la siguiente pregunta.
2. Transcribir el audio para poder guardarlo como texto.
3. Construir el libro de recuerdos y exportarlo.
4. Avisar a la familia si aparecen señales de angustia.
5. Nada más. No hay perfilado publicitario, ni cesión comercial, ni venta.

## 3. Quién consiente

El consentimiento se registra en el panel, es versionado y revocable, y lo
otorga **la familia**. Esto es un punto débil conocido: la persona cuya historia
se cuenta es la persona mayor, y es ella quien debería consentir.

Recomendación operativa: antes de la primera sesión, lee a la persona el
apartado 4 de este documento y registra su consentimiento verbal en la primera
grabación. Si el deterioro cognitivo impide un consentimiento válido, decide
con criterio médico y documenta la decisión.

## 4. Qué se cuenta y qué no

- El audio bruto **nunca** se envía al proveedor de IA. Solo viaja el texto
  transcrito y el contexto mínimo de la conversación.
- Los atributos marcados `x-sensible` en el esquema (por ejemplo, notas
  privadas de la familia) se excluyen del prompt y de la narración del libro.
- Las fotos no se envían a ningún proveedor: se guardan en el servidor y se
  incrustan localmente en el libro exportado.
- En `IA_MODE=demo` no sale ningún dato del servidor.

## 5. Terceros

Si se activa `IA_MODE=real`, el texto de la conversación y los recuerdos se
envían al proveedor configurado (`deepseek` o `tokenharbor`). Ese proveedor es
un encargado del tratamiento y requiere contrato y garantías de transferencia
internacional. Si se usa `STT_MODE=webspeech`, el reconocimiento lo hace el
navegador y puede implicar al fabricante del navegador; para evitarlo, usa
`STT_MODE=whisper` con el servicio local incluido en el compose.

## 6. Conservación

- El audio bruto se purga automáticamente pasados `retencion.audioDias`
  (365 por defecto en `config/limits.yaml`). El worker la ejecuta al arrancar y
  cada 6 horas; también se puede lanzar a mano con `npm run audio:purge`.
- La transcripción **se conserva** tras la purga: es el valor del producto y no
  contiene la voz. Si tampoco se quiere conservar, hay que borrar los recuerdos
  y los turnos.
- `retencion.audioDias: 0` desactiva la purga. En ese caso la conservación
  vuelve a depender del borrado manual.
- **Borrado completo**: en Ajustes, escribe `BORRAR` + el nombre de la persona.
  Se eliminan persona, consentimientos, sesiones, turnos, recuerdos, capítulos,
  libros, alertas, dispositivos, audio y fotos. La operación se detiene si el
  audio no se puede borrar, para no dejar huérfanos.

## 7. Seguridad

- Contraseñas con scrypt y salt aleatorio; nunca en claro.
- Tokens de dispositivo aleatorios de 32 bytes, guardados solo como hash,
  revocables y con caducidad (`seguridad.enlaceDispositivoDias`, 365 días). El
  enlace se canjea al abrirlo por una cookie `HttpOnly` y desaparece de la
  barra de direcciones.
- La sesión del panel vive en una cookie `HttpOnly` + `SameSite=Strict`: el
  navegador no guarda el token en ningún sitio que un script pueda leer. Caduca
  por inactividad (`JWT_TTL_HOURS`, 12 horas) y cerrar sesión la borra.
- Fotos servidas con autorización; nunca con URL pública adivinable.
- El panel guarda un registro de auditoría de las acciones sensibles (exportar,
  borrar, cambiar el consentimiento o los enlaces) con la cuenta y la fecha; no
  guarda el contenido de los recuerdos.
- El acceso se reparte por cuentas: quien administra puede crear una cuenta de
  solo lectura para un familiar que quiera mirar el libro sin poder exportar ni
  cambiar nada. Cada cuenta tiene su contraseña; no se comparte.
- El arranque en `NODE_ENV=production` se niega si siguen las credenciales de
  demostración o si la IA está en modo demo.
- Pendiente antes de producción: HTTPS obligatorio, backups cifrados y
  rotación de secretos.

## 8. Derechos de la persona

Acceso, rectificación, supresión, portabilidad y oposición. En el software:

- **Acceso y portabilidad**: Ajustes → Exportar todo (JSON).
- **Rectificación**: editar recuerdos en el panel.
- **Supresión**: borrado completo descrito arriba.
- **Retirada del consentimiento**: revocar en Ajustes; bloquea de inmediato
  nuevas sesiones y turnos.

## 9. Checklist antes de entregar a una familia real

- [ ] Sustituir `ADMIN_DEMO_PASSWORD`, `DEVICE_DEMO_TOKEN` y `JWT_SECRET`.
- [ ] Poner `NODE_ENV=production` e `IA_MODE=real` con proveedor y contrato.
- [ ] Servir todo por HTTPS y con `contentSecurityPolicy` activa.
- [ ] Definir responsable del tratamiento y canal de contacto.
- [ ] Firmar el contrato de encargado con el proveedor de IA.
- [ ] Probar una restauración de backup, no solo generarlo.
- [ ] Leer este documento a la persona mayor y registrarlo.
