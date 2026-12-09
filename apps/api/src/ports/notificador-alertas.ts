export interface NotificacionAlerta {
  alertaId: string
  personaId: string
  personaNombre: string
  sesionId: string
  nivel: string
  tipo: string
  mensaje: string
  createdAt: Date
}

/**
 * Puerto de aviso al familiar. Guardar la alerta solo sirve si alguien se
 * entera: este puerto saca la señal del panel hacia un canal real.
 *
 * Contrato: `notificar` no debe tumbar la conversación. Quien lo invoca
 * captura el fallo y lo registra; una alerta guardada sin aviso es mejor que
 * un turno perdido.
 */
export interface NotificadorAlertas {
  readonly canal: string
  notificar(notificacion: NotificacionAlerta): Promise<void>
}
