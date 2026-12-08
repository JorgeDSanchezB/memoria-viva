import type { CanalConversacion, MensajeCanal } from '../ports/canal-conversacion.js'

/** Canal por defecto: la conversación se muestra en la web. Siempre disponible. */
export class CanalWeb implements CanalConversacion {
  readonly id = 'web' as const

  disponible(): boolean {
    return true
  }

  async enviar(_mensaje: MensajeCanal): Promise<{ entregado: boolean; detalle: string }> {
    return { entregado: true, detalle: 'La respuesta se muestra en la vista de conversación.' }
  }
}
