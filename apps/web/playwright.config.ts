import { defineConfig } from '@playwright/test'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * Las pruebas corren en paralelo y cada spec entra al panel, así que superan el
 * límite de 5 inicios de sesión por minuto pensado para producción. Se usa una
 * copia de config/ con ese límite holgado: el resto de límites queda igual.
 */
function configDePrueba(): string {
  const dir = mkdtempSync(join(tmpdir(), 'mv-e2e-config-'))
  // __dirname funciona porque Playwright carga la config como CommonJS.
  cpSync(join(__dirname, '../../config'), dir, { recursive: true })
  const limites = join(dir, 'limits.yaml')
  writeFileSync(
    limites,
    readFileSync(limites, 'utf8')
      .replace('rateLimitLoginPerMin: 5', 'rateLimitLoginPerMin: 200')
      .replace('rateLimitGeneralPerMin: 120', 'rateLimitGeneralPerMin: 5000')
  )
  return dir
}

const CONFIG_DIR_PRUEBA = configDePrueba()

const apiEnv = {
  ...process.env,
  NODE_ENV: 'test',
  PORT: '3001',
  LOG_LEVEL: 'silent',
  IA_MODE: 'demo',
  IA_PROVIDER: 'fake',
  REPO_MODE: 'memoria',
  QUEUE_MODE: 'memoria',
  AUDIO_STORAGE: 'local',
  AUDIO_LOCAL_DIR: '/tmp/mv-e2e-audio',
  FOTOS_LOCAL_DIR: '/tmp/mv-e2e-fotos',
  STT_MODE: 'demo',
  TTS_MODE: 'webspeech',
  JWT_SECRET: 'clave-e2e-memoria-viva-1234567890',
  ADMIN_DEMO_EMAIL: 'familia@memoriaviva.local',
  ADMIN_DEMO_PASSWORD: 'familiar-demo-2026',
  DEVICE_DEMO_TOKEN: 'demo-dispositivo-madre-2026',
  DEMO_SEED_RECUERDOS: '5000',
  CONFIG_DIR: CONFIG_DIR_PRUEBA
}

export default defineConfig({
  testDir: './e2e',
  timeout: 45000,
  expect: { timeout: 10000 },
  retries: 0,
  // Un solo proceso de API detrás: más de dos workers lo satura y vuelve
  // las pruebas intermitentes.
  workers: 2,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure',
    // La app se sirve con `next start`, así que para el navegador también es
    // producción y el service worker se registraría. Se bloquea para que las
    // pruebas sean deterministas: el service worker no intercepta las
    // peticiones que las specs simulan con page.route.
    serviceWorkers: 'block'
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: /service-worker\.spec\.ts/,
      use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } }
    },
    {
      // El service worker solo se puede probar sin bloquearlo, así que va en su
      // propio proyecto con `serviceWorkers: allow`.
      name: 'service-worker',
      testMatch: /service-worker\.spec\.ts/,
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        serviceWorkers: 'allow'
      }
    }
  ],
  webServer: [
    {
      command: 'npx tsx src/server.ts',
      cwd: '../api',
      url: 'http://localhost:3001/api/v1/salud',
      timeout: 120000,
      reuseExistingServer: true,
      env: apiEnv
    },
    {
      command: 'npm run start',
      url: 'http://localhost:3000',
      timeout: 120000,
      reuseExistingServer: true,
      env: { ...process.env, PORT: '3000' }
    }
  ]
})
