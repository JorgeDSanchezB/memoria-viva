import 'dotenv/config'
import { cargarTodo, crearContenedor } from '../src/container.js'

/**
 * Purga manual del audio caducado. Pensado para cron o para ejecutarlo a mano:
 *
 *   npm run audio:purge -w @memoria-viva-api
 *
 * Respeta `retencion.audioDias` de config/limits.yaml. Con 0 no borra nada.
 */
async function main(): Promise<void> {
  const { env, config } = cargarTodo()
  const contenedor = crearContenedor({ env, config })
  try {
    const resultado = await contenedor.retencion.purgarAudio()
    if (resultado.audioDias <= 0) {
      console.log('[retencion] purga desactivada (retencion.audioDias = 0).')
      return
    }
    console.log(
      `[retencion] ${resultado.borrados} audios borrados de ${resultado.revisados} revisados ` +
        `(${resultado.fallos} fallos). Retención: ${resultado.audioDias} días.`
    )
    if (resultado.fallos > 0) process.exitCode = 1
  } finally {
    await contenedor.cerrar()
  }
}

main().catch((error) => {
  console.error('[retencion] no se pudo purgar el audio:', error)
  process.exit(1)
})
