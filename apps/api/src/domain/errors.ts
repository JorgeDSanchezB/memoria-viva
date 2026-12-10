/**
 * Errores de dominio con código estable y estado HTTP. El manejador global de
 * Fastify los convierte a application/problem+json (RFC 7807).
 */
export class ErrorDominio extends Error {
  readonly codigo: string
  readonly status: number
  readonly detalles?: Record<string, unknown>

  constructor(
    codigo: string,
    mensaje: string,
    status = 400,
    detalles?: Record<string, unknown>
  ) {
    super(mensaje)
    this.name = 'ErrorDominio'
    this.codigo = codigo
    this.status = status
    this.detalles = detalles
  }
}

export class ErrorValidacion extends ErrorDominio {
  constructor(mensaje: string, errores?: Record<string, unknown>) {
    super('validacion', mensaje, 422, errores)
    this.name = 'ErrorValidacion'
  }
}

export class ErrorAutorizacion extends ErrorDominio {
  constructor(mensaje = 'No tienes permiso para realizar esta acción.') {
    super('autorizacion', mensaje, 403)
    this.name = 'ErrorAutorizacion'
  }
}

export class ErrorAutenticacion extends ErrorDominio {
  constructor(mensaje = 'Debes iniciar sesión para continuar.') {
    super('autenticacion', mensaje, 401)
    this.name = 'ErrorAutenticacion'
  }
}

export class ErrorNoEncontrado extends ErrorDominio {
  constructor(mensaje = 'El recurso solicitado no existe.') {
    super('no_encontrado', mensaje, 404)
    this.name = 'ErrorNoEncontrado'
  }
}

export class ErrorConflicto extends ErrorDominio {
  constructor(mensaje: string, codigo = 'conflicto') {
    super(codigo, mensaje, 409)
    this.name = 'ErrorConflicto'
  }
}

export class ErrorDemasiadasPeticiones extends ErrorDominio {
  readonly reintentarEnSegundos: number

  constructor(
    mensaje: string,
    reintentarEnSegundos: number,
    codigo = 'demasiados_intentos'
  ) {
    super(codigo, mensaje, 429, { reintentarEnSegundos })
    this.name = 'ErrorDemasiadasPeticiones'
    this.reintentarEnSegundos = reintentarEnSegundos
  }
}

export class ErrorConfiguracion extends ErrorDominio {
  constructor(mensaje: string) {
    super('configuracion', mensaje, 500)
    this.name = 'ErrorConfiguracion'
  }
}

export class ErrorIA extends ErrorDominio {
  readonly tipo: 'timeout' | 'rate_limit' | 'servidor' | 'contenido_invalido' | 'red'

  constructor(
    tipo: ErrorIA['tipo'],
    mensaje: string,
    detalles?: Record<string, unknown>
  ) {
    super('ia_no_disponible', mensaje, 503, detalles)
    this.name = 'ErrorIA'
    this.tipo = tipo
  }
}
