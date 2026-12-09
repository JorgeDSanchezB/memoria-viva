import 'dotenv/config'
import { Worker } from 'bullmq'
import { Redis } from 'ioredis'
import { cargarTodo, crearContenedor } from './container.js'
import { COLA_LIBROS, COLA_TURNOS } from './adapters/cola/bullmq.js'

async function main(): Promise<void> {
  const { env, config } = cargarTodo()
  if (env.QUEUE_MODE !== 'bullmq') {
    console.error('[memoria-viva] El worker requiere QUEUE_MODE=bullmq.')
    process.exit(1)
  }
  const contenedor = crearContenedor({ env, config })
  const conexion = new Redis(env.REDIS_URL ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: null
  })

  const workerTurnos = new Worker(
    COLA_TURNOS,
    async (job) => {
      const data = job.data as { turnoId: string }
      await contenedor.procesador.procesar(data.turnoId)
    },
    { connection: conexion, concurrency: 2 }
  )
  const workerLibros = new Worker(
    COLA_LIBROS,
    async (job) => {
      const data = job.data as { personaId: string }
      await contenedor.libro.generar(data.personaId)
    },
    { connection: conexion, concurrency: 1 }
  )

  workerTurnos.on('failed', (job, error) => {
    console.error(`[worker] turno ${job?.id} falló`, error.message)
  })
  workerLibros.on('failed', (job, error) => {
    console.error(`[worker] libro ${job?.id} falló`, error.message)
  })

  console.log('[memoria-viva] worker escuchando cola BullMQ')

  // Purga de audio: al arrancar y cada 6 horas. Es idempotente, así que dos
  // réplicas del worker no se pisan.
  const purgar = async (): Promise<void> => {
    try {
      const resultado = await contenedor.retencion.purgarAudio()
      if (resultado.borrados > 0 || resultado.fallos > 0) {
        console.log(
          `[retencion] audio: ${resultado.borrados} borrados, ${resultado.fallos} fallos, ` +
            `${resultado.revisados} revisados (retención ${resultado.audioDias} días)`
        )
      }
    } catch (error) {
      console.error('[retencion] la purga de audio falló', error)
    }
  }
  void purgar()
  const intervaloPurga = setInterval(() => void purgar(), 6 * 3600 * 1000)

  const cerrar = async (): Promise<void> => {
    clearInterval(intervaloPurga)
    await workerTurnos.close()
    await workerLibros.close()
    await conexion.quit()
    await contenedor.cerrar()
    process.exit(0)
  }
  process.on('SIGTERM', cerrar)
  process.on('SIGINT', cerrar)
}

main().catch((error) => {
  console.error('[memoria-viva] No se pudo arrancar el worker:', error)
  process.exit(1)
})
