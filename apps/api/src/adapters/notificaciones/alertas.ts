import type {
  NotificacionAlerta,
  NotificadorAlertas
} from '../../ports/notificador-alertas.js'

type Registro = (nivel: 'info' | 'warn' | 'error', mensaje: string) => void

/**
 * Aviso por log. Es el canal por defecto: no requiere infraestructura y deja
 * rastro en la recolección de logs del servidor, que es donde una familia con
 * poco tráfico mira de verdad.
 */
export class NotificadorLog implements NotificadorAlertas {
  readonly canal = 'log'

  constructor(private readonly registrar: Registro = registroPorDefecto) {}

  async notificar(n: NotificacionAlerta): Promise<void> {
    this.registrar(
      'warn',
      `[alerta] ${n.personaNombre}: ${n.mensaje} (nivel ${n.nivel}, sesión ${n.sesionId})`
    )
  }
}

/** Descarta el aviso. Solo para pruebas y para entornos sin canal configurado. */
export class NotificadorNulo implements NotificadorAlertas {
  readonly canal = 'ninguno'

  async notificar(): Promise<void> {}
}

export interface OpcionesWebhook {
  url: string
  token?: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

/**
 * Aviso por webhook genérico: sirve para Slack, Discord, un automatizador o
 * la puerta de entrada de un servicio de correo. Envía JSON plano y falla con
 * error si el receptor responde 4xx/5xx, para que quede registrado.
 */
export class NotificadorWebhook implements NotificadorAlertas {
  readonly canal = 'webhook'

  constructor(private readonly opciones: OpcionesWebhook) {}

  async notificar(n: NotificacionAlerta): Promise<void> {
    const controlador = new AbortController()
    const temporizador = setTimeout(
      () => controlador.abort(),
      this.opciones.timeoutMs ?? 5000
    )
    try {
      const respuesta = await (this.opciones.fetchImpl ?? fetch)(this.opciones.url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(this.opciones.token ? { authorization: `Bearer ${this.opciones.token}` } : {})
        },
        body: JSON.stringify({
          tipo: 'alerta_bienestar',
          alertaId: n.alertaId,
          persona: n.personaNombre,
          personaId: n.personaId,
          sesionId: n.sesionId,
          nivel: n.nivel,
          motivo: n.tipo,
          mensaje: n.mensaje,
          creadaEn: n.createdAt.toISOString()
        }),
        signal: controlador.signal
      })
      if (!respuesta.ok) {
        throw new Error(`El webhook respondió ${respuesta.status}.`)
      }
    } finally {
      clearTimeout(temporizador)
    }
  }
}

/**
 * Reparte el aviso entre varios canales. Un canal caído no impide que los
 * demás se enteren; los fallos se acumulan y se lanzan al final.
 */
export class NotificadorMultiple implements NotificadorAlertas {
  readonly canal: string

  constructor(private readonly canales: NotificadorAlertas[]) {
    this.canal = canales.map((c) => c.canal).join('+') || 'ninguno'
  }

  async notificar(n: NotificacionAlerta): Promise<void> {
    const resultados = await Promise.allSettled(
      this.canales.map((canal) => canal.notificar(n))
    )
    const fallos = resultados.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected'
    )
    if (fallos.length > 0) {
      throw new Error(
        fallos.map((f) => (f.reason instanceof Error ? f.reason.message : 'fallo')).join(' | ')
      )
    }
  }
}

function registroPorDefecto(nivel: 'info' | 'warn' | 'error', mensaje: string): void {
  const linea = `${new Date().toISOString()} ${nivel.toUpperCase()} ${mensaje}`
  if (nivel === 'error') console.error(linea)
  else if (nivel === 'warn') console.warn(linea)
  else console.log(linea)
}
