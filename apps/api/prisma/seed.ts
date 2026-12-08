import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { cargarTodo } from '../src/container.js'
import { PrismaClientRepositorios } from '../src/adapters/repositorios/prisma.js'
import { sembrarDemo } from '../src/seed-demo.js'

async function main(): Promise<void> {
  const { env, config } = cargarTodo()
  const db = new PrismaClient()
  const repos = new PrismaClientRepositorios(db)
  const existentes = await repos.personas.contar()
  if (existentes > 0) {
    console.log('[seed] La base de datos ya contiene datos; no se siembra de nuevo.')
    await db.$disconnect()
    return
  }
  const resultado = await sembrarDemo(repos, config, {
    email: env.ADMIN_DEMO_EMAIL,
    password: env.ADMIN_DEMO_PASSWORD,
    token: env.DEVICE_DEMO_TOKEN,
    recuerdos: env.DEMO_SEED_RECUERDOS
  })
  console.log(
    `[seed] Persona ${resultado.personaId}; ${resultado.recuerdosCreados} recuerdos; admin ${resultado.familiarEmail}.`
  )
  await db.$disconnect()
}

main().catch((error) => {
  console.error('[seed] Error:', error)
  process.exit(1)
})
