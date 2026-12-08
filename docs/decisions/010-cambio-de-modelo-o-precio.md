# ADR 010: cambios de modelo o de precio en el proveedor de IA

**Estado**: aceptada.

## Problema

DeepSeek puede cambiar el nombre del modelo, el precio o la disponibilidad. La aplicación no puede romperse ni quedar atada a un identificador obsoleto.

## Decisión

- `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL` y `DEEPSEEK_API_KEY` son configuración de entorno.
- El puerto `EntrevistadorIA` aísla al proveedor; el núcleo no conoce el modelo.
- El modo demo permite desarrollar y probar sin red.
- El segundo adaptador falso (`SegundoProveedorEntrevistador`) demuestra que se puede conmutar por variable de entorno.
- El presupuesto y los límites de tokens se configuran en `config/limits.yaml`.

## Coste

- Hay que revisar la configuración al cambiar de modelo.
- Puede haber diferencias de calidad o de formato entre modelos.
- El coste real depende del proveedor y del volumen de uso.

## Alternativa descartada

Fijar el modelo en el código. Se descartó porque obligaría a desplegar para cambiar de modelo y acoplaría el núcleo al proveedor. También se descartó abstraer con un SDK multi-proveedor adicional: añade una dependencia sin aportar valor frente al puerto propio.

## Consecuencias

- Cambiar de modelo o de proveedor es cambiar variables y, si hace falta, añadir un adaptador.
- Las pruebas no dependen de la red ni de credenciales.
- El nombre exacto del modelo lo fija quien despliega; la aplicación no lo inventa.
