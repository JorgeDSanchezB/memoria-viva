/**
 * Estado de los contadores de abuso (fallos de login y bloqueos).
 *
 * Con un solo proceso de API basta la memoria. Con varias instancias detrás de
 * un balanceador cada una contaría por su cuenta, así que el mismo contrato se
 * implementa sobre Redis: `CONTADORES_MODE=redis` y `REDIS_URL`.
 */
export interface AlmacenContadores {
  /** Suma un fallo a la clave y devuelve el total dentro de la ventana. */
  incrementar(clave: string, ventanaMs: number): Promise<number>
  /** Marca la clave como bloqueada durante `bloqueoMs`. */
  bloquear(clave: string, bloqueoMs: number): Promise<void>
  /** Milisegundos que le quedan al bloqueo; 0 si no está bloqueada. */
  bloqueoRestanteMs(clave: string): Promise<number>
  /** Borra contador y bloqueo de la clave. */
  limpiar(clave: string): Promise<void>
}
