import 'dotenv/config'
import { fileURLToPath } from 'node:url'
import { cargarEnv } from '../src/config/env.js'
import { cargarConfiguracion } from '../src/config/index.js'

/**
 * Valida el entorno y los ficheros de `config/` sin tocar base de datos ni red.
 * Sirve como comprobación previa en CI y en el arranque.
 */
const raizRepositorio = fileURLToPath(new URL('../../../', import.meta.url))

const env = cargarEnv({
  // Valores mínimos para que la validación funcione sin .env ni servicios.
  JWT_SECRET: 'validacion-de-configuracion-1234567890',
  REPO_MODE: 'memoria',
  QUEUE_MODE: 'memoria',
  CONFIG_DIR: raizRepositorio + 'config',
  ...process.env
})

const config = cargarConfiguracion(env.CONFIG_DIR, env.ESQUEMA_RECUERDOS_PATH)

console.log(
  JSON.stringify(
    {
      ok: true,
      ia: `${env.IA_MODE}/${env.IA_PROVIDER}`,
      esquema: config.esquema.version,
      preguntas: config.preguntas.preguntas.length,
      etapas: config.preguntas.etapas.length,
      tipos: config.tipos.tipos.map((t) => t.id),
      limites: {
        paginacion: config.limites.paginacion,
        audio: config.limites.audio,
        sesion: config.limites.sesion
      }
    },
    null,
    2
  )
)
