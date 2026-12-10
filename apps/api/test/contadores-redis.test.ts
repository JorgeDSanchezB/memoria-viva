import { describe, it, expect } from 'vitest'
import { ContadoresRedis, type ClienteContadores } from '../src/adapters/contadores/redis.js'
import { ServicioBloqueoLogin } from '../src/services/bloqueo-login.js'

interface Entrada {
  valor: number
  expiraEn: number | null
}

/**
 * Doble en memoria de lo poco que usa el adaptador. No hay servidor Redis en
 * este entorno: lo que se prueba aquí es la lógica de claves y caducidades.
 */
class RedisFalso implements ClienteContadores {
  ahora = 0
  readonly datos = new Map<string, Entrada>()

  private viva(clave: string): Entrada | undefined {
    const entrada = this.datos.get(clave)
    if (!entrada) return undefined
    if (entrada.expiraEn !== null && this.ahora >= entrada.expiraEn) {
      this.datos.delete(clave)
      return undefined
    }
    return entrada
  }

  async incr(clave: string): Promise<number> {
    const entrada = this.viva(clave) ?? { valor: 0, expiraEn: null }
    entrada.valor += 1
    this.datos.set(clave, entrada)
    return entrada.valor
  }

  async pexpire(clave: string, ms: number): Promise<number> {
    const entrada = this.viva(clave)
    if (!entrada) return 0
    entrada.expiraEn = this.ahora + ms
    return 1
  }

  async set(clave: string, valor: string, _modo: 'PX', ms: number): Promise<string> {
    this.datos.set(clave, { valor: Number(valor), expiraEn: this.ahora + ms })
    return 'OK'
  }

  async pttl(clave: string): Promise<number> {
    const entrada = this.viva(clave)
    if (!entrada) return -2
    if (entrada.expiraEn === null) return -1
    return entrada.expiraEn - this.ahora
  }

  async del(...claves: string[]): Promise<number> {
    let borradas = 0
    for (const clave of claves) {
      if (this.datos.delete(clave)) borradas += 1
    }
    return borradas
  }
}

describe('contadores compartidos en Redis', () => {
  it('suma fallos con ventana y bloquea con caducidad propia', async () => {
    const redis = new RedisFalso()
    const contadores = new ContadoresRedis(redis)

    expect(await contadores.incrementar('cuenta:a', 5000)).toBe(1)
    expect(await contadores.incrementar('cuenta:a', 5000)).toBe(2)

    await contadores.bloquear('cuenta:a', 1000)
    expect(await contadores.bloqueoRestanteMs('cuenta:a')).toBe(1000)

    redis.ahora = 1200
    expect(await contadores.bloqueoRestanteMs('cuenta:a')).toBe(0)

    await contadores.limpiar('cuenta:a')
    expect(await contadores.incrementar('cuenta:a', 5000)).toBe(1)
  })

  it('cuando vence la ventana, el contador vuelve a uno', async () => {
    const redis = new RedisFalso()
    const contadores = new ContadoresRedis(redis)

    await contadores.incrementar('ip:1', 5000)
    redis.ahora = 5000
    expect(await contadores.incrementar('ip:1', 5000)).toBe(1)
  })

  it('dos instancias comparten el mismo contador', async () => {
    const redis = new RedisFalso()
    const instanciaA = new ContadoresRedis(redis)
    const instanciaB = new ContadoresRedis(redis)

    await instanciaA.incrementar('cuenta:a', 5000)
    expect(await instanciaB.incrementar('cuenta:a', 5000)).toBe(2)
  })

  it('el bloqueo progresivo funciona sobre el almacén compartido', async () => {
    const redis = new RedisFalso()
    const opciones = { intentosFallidos: 2, bloqueoMs: 1000, ventanaMs: 5000 }
    const servicioA = new ServicioBloqueoLogin(opciones, new ContadoresRedis(redis))
    const servicioB = new ServicioBloqueoLogin(opciones, new ContadoresRedis(redis))

    // Un fallo en cada instancia: sin estado compartido no habría bloqueo.
    await servicioA.registrarFallo('cuenta:a')
    await servicioB.registrarFallo('cuenta:a')

    expect((await servicioA.estado('cuenta:a')).bloqueado).toBe(true)
    expect((await servicioB.estado('cuenta:a')).bloqueado).toBe(true)

    redis.ahora = 1500
    expect((await servicioB.estado('cuenta:a')).bloqueado).toBe(false)
  })
})
