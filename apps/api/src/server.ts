import 'dotenv/config'
import { cargarTodo, crearContenedor } from './container.js'
import { construirApp } from './http/app.js'
import { sembrarDemo } from './seed-demo.js'

async function main(): Promise<void> {
  const { env, config } = cargarTodo()
  const contenedor = crearContenedor({ env, config })

  if (env.REPO_MODE === 'memoria') {
    const existentes = await contenedor.repos.personas.contar()
    if (existentes === 0) {
      await sembrarDemo(contenedor.repos, config, {
        email: env.ADMIN_DEMO_EMAIL,
        password: env.ADMIN_DEMO_PASSWORD,
        token: env.DEVICE_DEMO_TOKEN,
        recuerdos: env.DEMO_SEED_RECUERDOS
      })
    }
  }

  const app = await construirApp(contenedor)
  const cerrar = async (): Promise<void> => {
    await app.close()
    await contenedor.cerrar()
    process.exit(0)
  }
  process.on('SIGTERM', cerrar)
  process.on('SIGINT', cerrar)

  await app.listen({ port: env.PORT, host: '0.0.0.0' })
  console.log(
    `[memoria-viva] API escuchando en :${env.PORT} (IA: ${env.IA_MODE}/${contenedor.entrevistador.proveedor}, repo: ${env.REPO_MODE})`
  )
}

main().catch((error) => {
  console.error('[memoria-viva] No se pudo arrancar la API:', error)
  process.exit(1)
})
