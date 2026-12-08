import { cargarTodo } from '../src/container.js'

const { env, config } = cargarTodo()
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
