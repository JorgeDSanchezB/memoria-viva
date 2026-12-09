import { describe, it, expect } from 'vitest'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CONFIG_DIR, crearAppDePrueba, cerrarApp, envDePrueba } from './helpers.js'
import { cargarConfiguracion } from '../src/config/index.js'

function configConRetencion(audioDias: number): { config: ReturnType<typeof cargarConfiguracion>; dir: string } {
  const dir = mkdtempSync(join(tmpdir(), 'mv-retencion-'))
  cpSync(CONFIG_DIR, dir, { recursive: true })
  const ruta = join(dir, 'limits.yaml')
  writeFileSync(
    ruta,
    readFileSync(ruta, 'utf8').replace('audioDias: 365', `audioDias: ${audioDias}`)
  )
  return { config: cargarConfiguracion(dir), dir }
}

/** Crea un turno con audio y le envejece la fecha para simular antigüedad. */
async function turnoConAudioViejo(
  contenedor: Parameters<typeof cerrarApp>[1],
  dias: number
): Promise<{ turnoId: string; audioRef: string }> {
  const personas = await contenedor.repos.personas.listar({ limit: 1 })
  const personaId = personas.items[0].id
  const sesion = await contenedor.repos.sesiones.crear({
    personaId,
    tokenDispositivoId: null
  })
  const guardado = await contenedor.almacen.guardar(Buffer.from('audio de prueba'), 'audio/webm')
  const turno = await contenedor.repos.turnos.crear({
    sesionId: sesion.id,
    rol: 'usuaria',
    estado: 'respondido',
    audioRef: guardado.ref,
    audioSha256: guardado.sha256,
    transcripcion: 'Una historia que quiero conservar.',
    texto: null,
    confianza: 0.9,
    intentos: 0
  })
  await contenedor.repos.turnos.actualizar(turno.id, {
    createdAt: new Date(Date.now() - dias * 86400000)
  })
  return { turnoId: turno.id, audioRef: guardado.ref }
}

describe('retención de audio', () => {
  it('borra el audio caducado y conserva la transcripción', async () => {
    const { config, dir } = configConRetencion(30)
    const prueba = await crearAppDePrueba({
      config,
      env: envDePrueba({ CONFIG_DIR: dir })
    })
    const { app, contenedor } = prueba
    try {
      const { turnoId, audioRef } = await turnoConAudioViejo(contenedor, 40)
      const reciente = await turnoConAudioViejo(contenedor, 2)

      const resultado = await contenedor.retencion.purgarAudio()
      expect(resultado.audioDias).toBe(30)
      expect(resultado.borrados).toBe(1)
      expect(resultado.fallos).toBe(0)

      const viejo = await contenedor.repos.turnos.obtenerPorId(turnoId)
      expect(viejo?.audioRef).toBeNull()
      expect(viejo?.transcripcion).toBe('Una historia que quiero conservar.')

      const nuevo = await contenedor.repos.turnos.obtenerPorId(reciente.turnoId)
      expect(nuevo?.audioRef).toBe(reciente.audioRef)

      // El audio ya no se puede leer del almacén.
      await expect(contenedor.almacen.obtener(audioRef)).rejects.toThrow()
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('con audioDias=0 no borra nada', async () => {
    const { config, dir } = configConRetencion(0)
    const prueba = await crearAppDePrueba({
      config,
      env: envDePrueba({ CONFIG_DIR: dir })
    })
    const { app, contenedor } = prueba
    try {
      const { turnoId } = await turnoConAudioViejo(contenedor, 900)
      const resultado = await contenedor.retencion.purgarAudio()
      expect(resultado.borrados).toBe(0)
      expect(resultado.revisados).toBe(0)
      const turno = await contenedor.repos.turnos.obtenerPorId(turnoId)
      expect(turno?.audioRef).not.toBeNull()
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('procesa más de un lote sin dejar audio huérfano', async () => {
    const { config, dir } = configConRetencion(10)
    const pequeña = { ...config, limites: { ...config.limites, retencion: { audioDias: 10, lote: 2 } } }
    const prueba = await crearAppDePrueba({
      config: pequeña,
      env: envDePrueba({ CONFIG_DIR: dir })
    })
    const { app, contenedor } = prueba
    try {
      for (let i = 0; i < 5; i += 1) await turnoConAudioViejo(contenedor, 30)
      const resultado = await contenedor.retencion.purgarAudio()
      expect(resultado.borrados).toBe(5)
      const pendientes = await contenedor.repos.turnos.listarConAudioAntesDe(
        new Date(Date.now() - 10 * 86400000),
        100
      )
      expect(pendientes).toHaveLength(0)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })

  it('el servicio es idempotente: dos pasadas seguidas no fallan', async () => {
    const { config, dir } = configConRetencion(30)
    const prueba = await crearAppDePrueba({
      config,
      env: envDePrueba({ CONFIG_DIR: dir })
    })
    const { app, contenedor } = prueba
    try {
      await turnoConAudioViejo(contenedor, 40)
      const primera = await contenedor.retencion.purgarAudio()
      const segunda = await contenedor.retencion.purgarAudio()
      expect(primera.borrados).toBe(1)
      expect(segunda.borrados).toBe(0)
    } finally {
      await cerrarApp(app, contenedor)
    }
  })
})
