import {
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual
} from 'node:crypto'
import type { Repositorios } from '../ports/repositorios.js'
import type { Persona } from '../domain/types.js'
import {
  ErrorAutenticacion,
  ErrorAutorizacion,
  ErrorConflicto,
  ErrorNoEncontrado,
  ErrorValidacion
} from '../domain/errors.js'

export interface SesionAdmin {
  familiarId: string
  nombre: string
  email: string
  rol: 'admin' | 'editor'
}

export interface SesionDispositivo {
  token: string
  personaId: string
  persona: Persona
  /** Caducidad del enlace; `null` si no caduca. */
  expiresAt: Date | null
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derivada = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derivada}`
}

export function verificarPassword(password: string, guardado: string): boolean {
  const [salt, hash] = guardado.split(':')
  if (!salt || !hash) return false
  const derivada = scryptSync(password, salt, 64)
  const esperada = Buffer.from(hash, 'hex')
  if (derivada.length !== esperada.length) return false
  return timingSafeEqual(derivada, esperada)
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export class ServicioAuth {
  constructor(
    private readonly repos: Repositorios,
    private readonly secret: string,
    private readonly ttlHoras: number,
    /** Días que vale un enlace de dispositivo. 0 = sin caducidad. */
    private readonly validezEnlaceDias = 365
  ) {}

  async login(email: string, password: string): Promise<{ token: string; familiar: SesionAdmin }> {
    const familiar = await this.repos.familiares.obtenerPorEmail(email)
    if (!familiar || !verificarPassword(password, familiar.passwordHash)) {
      throw new ErrorAutenticacion('Correo o contraseña incorrectos.')
    }
    return {
      token: this.firmar(familiar.id, familiar.rol),
      familiar: {
        familiarId: familiar.id,
        nombre: familiar.nombre,
        email: familiar.email,
        rol: familiar.rol as 'admin' | 'editor'
      }
    }
  }

  /**
   * Registra a la primera persona de la familia. Es el único punto de alta
   * abierto: en cuanto existe un familiar, el registro se cierra y el acceso
   * se pide a quien administra.
   */
  async registrar(
    nombre: string,
    email: string,
    password: string
  ): Promise<{ token: string; familiar: SesionAdmin }> {
    const existentes = await this.repos.familiares.contar()
    if (existentes > 0) {
      throw new ErrorAutorizacion(
        'Ya hay una familia registrada. Pide acceso a la persona que administra el panel.'
      )
    }
    const correo = email.trim().toLowerCase()
    const yaExiste = await this.repos.familiares.obtenerPorEmail(correo)
    if (yaExiste) throw new ErrorConflicto('Ese correo ya está registrado.', 'email_duplicado')
    const familiar = await this.repos.familiares.crear({
      nombre: nombre.trim(),
      email: correo,
      passwordHash: hashPassword(password),
      rol: 'admin'
    })
    return {
      token: this.firmar(familiar.id, familiar.rol),
      familiar: {
        familiarId: familiar.id,
        nombre: familiar.nombre,
        email: familiar.email,
        rol: 'admin'
      }
    }
  }

  async cambiarPassword(
    familiarId: string,
    passwordActual: string,
    passwordNueva: string
  ): Promise<void> {
    const familiar = await this.repos.familiares.obtenerPorId(familiarId)
    if (!familiar) throw new ErrorAutenticacion('La sesión no es válida.')
    if (!verificarPassword(passwordActual, familiar.passwordHash)) {
      throw new ErrorAutenticacion('La contraseña actual no es correcta.')
    }
    if (verificarPassword(passwordNueva, familiar.passwordHash)) {
      throw new ErrorValidacion('La contraseña nueva debe ser distinta de la actual.')
    }
    const actualizado = await this.repos.familiares.actualizarPassword(
      familiarId,
      hashPassword(passwordNueva)
    )
    if (!actualizado) throw new ErrorAutenticacion('La sesión no es válida.')
  }

  private firmar(familiarId: string, rol: string): string {
    const exp = Math.floor(Date.now() / 1000) + this.ttlHoras * 3600
    const payload = { sub: familiarId, rol, exp }
    const cuerpo = base64url(JSON.stringify(payload))
    const cabecera = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    const firma = createHmac('sha256', this.secret)
      .update(`${cabecera}.${cuerpo}`)
      .digest('base64url')
    return `${cabecera}.${cuerpo}.${firma}`
  }

  /**
   * Emite un token nuevo para una sesión ya verificada. Se usa al renovar la
   * cookie: la sesión del panel caduca por inactividad, no por la hora del
   * acceso. La firma sigue siendo la misma; solo cambia la caducidad.
   */
  renovarToken(familiarId: string, rol: string): string {
    return this.firmar(familiarId, rol)
  }

  async verificarJwt(token: string): Promise<SesionAdmin> {
    const partes = token.split('.')
    if (partes.length !== 3) throw new ErrorAutenticacion('Sesión inválida.')
    const [cabecera, cuerpo, firma] = partes
    const esperada = createHmac('sha256', this.secret)
      .update(`${cabecera}.${cuerpo}`)
      .digest()
    let recibida: Buffer
    try {
      recibida = Buffer.from(firma, 'base64url')
    } catch {
      throw new ErrorAutenticacion('Sesión inválida.')
    }
    if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) {
      throw new ErrorAutenticacion('Sesión inválida.')
    }
    let payload: { sub?: string; rol?: string; exp?: number }
    try {
      payload = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'))
    } catch {
      throw new ErrorAutenticacion('Sesión inválida.')
    }
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      throw new ErrorAutenticacion('La sesión ha caducado.')
    }
    const familiar = await this.repos.familiares.obtenerPorId(payload.sub)
    if (!familiar) throw new ErrorAutenticacion('La sesión pertenece a un familiar eliminado.')
    return {
      familiarId: familiar.id,
      nombre: familiar.nombre,
      email: familiar.email,
      rol: familiar.rol as 'admin' | 'editor'
    }
  }

  async crearDispositivo(
    personaId: string,
    nombre: string
  ): Promise<{ token: string; expiresAt: Date | null }> {
    const token = randomBytes(32).toString('base64url')
    const expiresAt =
      this.validezEnlaceDias > 0
        ? new Date(Date.now() + this.validezEnlaceDias * 24 * 3600 * 1000)
        : null
    await this.repos.dispositivos.crear({
      personaId,
      tokenHash: hashToken(token),
      nombre,
      expiresAt
    })
    return { token, expiresAt }
  }

  async autenticarDispositivo(token: string): Promise<SesionDispositivo> {
    const registro = await this.repos.dispositivos.buscarPorHash(hashToken(token))
    if (!registro) throw new ErrorAutenticacion('Enlace de dispositivo inválido.')
    if (registro.revocadoEn) {
      throw new ErrorAutorizacion('Este enlace fue revocado por la familia.')
    }
    if (registro.expiresAt && registro.expiresAt < new Date()) {
      throw new ErrorAutenticacion('Este enlace ha caducado.')
    }
    const persona = await this.repos.personas.obtenerPorId(registro.personaId)
    if (!persona) throw new ErrorNoEncontrado('La persona vinculada al enlace ya no existe.')
    await this.repos.dispositivos.tocarUso(registro.id, new Date())
    return {
      token,
      personaId: persona.id,
      persona,
      expiresAt: registro.expiresAt ?? null
    }
  }
}
