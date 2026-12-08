export interface MensajeCanal {
  personaId: string
  texto: string
}

/**
 * Puerto de canal de conversación. WhatsApp y llamada telefónica son canales
 * futuros que requerirían credenciales verificadas; el canal web es el único
 * activo en esta versión y funciona sin credenciales externas.
 */
export interface CanalConversacion {
  readonly id: 'web' | 'whatsapp' | 'telefono'
  disponible(): boolean
  enviar(mensaje: MensajeCanal): Promise<{ entregado: boolean; detalle: string }>
}
