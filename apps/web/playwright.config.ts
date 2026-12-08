import { defineConfig } from '@playwright/test'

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
  STT_MODE: 'demo',
  TTS_MODE: 'webspeech',
  JWT_SECRET: 'clave-e2e-memoria-viva-1234567890',
  ADMIN_DEMO_EMAIL: 'familia@memoriaviva.local',
  ADMIN_DEMO_PASSWORD: 'familiar-demo-2026',
  DEVICE_DEMO_TOKEN: 'demo-dispositivo-madre-2026',
  DEMO_SEED_RECUERDOS: '5000',
  CONFIG_DIR: '../../config'
}

export default defineConfig({
  testDir: './e2e',
  timeout: 45000,
  expect: { timeout: 10000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'retain-on-failure'
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } }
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
