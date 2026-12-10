import { randomBytes } from 'node:crypto'
import type { Pagina, Repositorios, RolFamiliar } from '../ports/repositorios.js'
import type { Familiar } from '../domain/types.js'
import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from '../domain/errors.js'
import { hashPassword } from './auth.js'

export interface NuevoFamiliar {
  nombre: string
  email: string
  rol: RolFamiliar
}

export interface FamiliarConPassword {
  familiar: Familiar
  /** Contraseña temporal que se muestra una sola vez al administrador. */
  passwordTemporal: string
}

/**
 * Quién tiene acceso al panel. Hasta ahora solo existía la cuenta inicial; sin
 * esta puerta, el rol `lector` no se podía usar y dar acceso a otro familiar
 * obligaba a compartir la contraseña de todos.
 */
export class ServicioFamilia {
  constructor(private readonly repos: Repositorios) {}

  listar(limit: number, cursor: string | null): Promise<Pagina<Familiar>> {
    return this.repos.familiares.listar({ limit, cursor })
  }

  async crear(datos: NuevoFamiliar): Promise<FamiliarConPassword> {
    const email = datos.email.trim().toLowerCase()
    const yaExiste = await this.repos.familiares.obtenerPorEmail(email)
    if (yaExiste) {
      throw new ErrorConflicto('Ese correo ya tiene acceso al panel.', 'email_duplicado')
    }
    const passwordTemporal = randomBytes(9).toString('base64url')
    const familiar = await this.repos.familiares.crear({
      nombre: datos.nombre.trim(),
      email,
      passwordHash: hashPassword(passwordTemporal),
      rol: datos.rol
    })
    return { familiar, passwordTemporal }
  }

  /**
   * Quita el acceso. Dos guardas: nadie se borra a sí mismo (dejaría la familia
   * sin quien administre) y no se puede eliminar al último administrador.
   */
  async borrar(id: string, quienPide: string): Promise<Familiar> {
    if (id === quienPide) throw new ErrorValidacion('No puedes quitarte tu propio acceso.')
    const familiar = await this.repos.familiares.obtenerPorId(id)
    if (!familiar) throw new ErrorNoEncontrado('Ese familiar no existe.')
    if (familiar.rol === 'admin') {
      const administradores = await this.repos.familiares.contarPorRol('admin')
      if (administradores <= 1) {
        throw new ErrorConflicto('La familia necesita al menos un administrador.')
      }
    }
    await this.repos.familiares.borrar(id)
    return familiar
  }
}