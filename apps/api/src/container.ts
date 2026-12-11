import { PrismaClient } from '@prisma/client'
import { Redis } from 'ioredis'
import { cargarEnv, type Env } from './config/env.js'
import { cargarConfiguracion, type Configuracion } from './config/index.js'
import type { Repositorios } from './ports/repositorios.js'
import type { AlmacenContadores } from './ports/contadores.js'
import type { EntrevistadorIA } from './ports/entrevistador-ia.js'
import type { Transcriptor } from './ports/transcriptor.js'
import type { AlmacenAudio } from './ports/almacenamiento-audio.js'
import type { AlmacenFotos } from './ports/almacenamiento-fotos.js'
import type { PuertoCola } from './ports/cola.js'
import type { ExportadorLibro } from './ports/exportador-libro.js'
import type { NotificadorAlertas } from './ports/notificador-alertas.js'
import type { RedactorLibro } from './ports/redactor-libro.js'
import { RepositoriosMemoria } from './adapters/repositorios/memoria.js'
import { PrismaClientRepositorios } from './adapters/repositorios/prisma.js'
import { DeepSeekEntrevistador } from './adapters/ia/deepseek.js'
import { RedactorIaLibro } from './adapters/ia/redactor-libro.js'
import { RedactorPlantilla } from './adapters/ia/redactor-plantilla.js'
import { FakeDeepSeekEntrevistador, SegundoProveedorEntrevistador } from './adapters/ia/fake.js'
import { DemoTranscriptor, WhisperLocalTranscriptor, WebSpeechTranscriptor } from './adapters/stt/transcriptores.js'
import { AlmacenAudioLocal } from './adapters/audio/local.js'
import { AlmacenAudioS3 } from './adapters/audio/s3.js'
import { AlmacenFotosLocal } from './adapters/fotos/local.js'
import { ColaBullMQ } from './adapters/cola/bullmq.js'
import { ColaMemoria } from './adapters/cola/memoria.js'
import { ExportadorHtmlLibro } from './adapters/exportador/html.js'
import { ExportadorPdfLibro } from './adapters/exportador/pdf.js'
import {
  NotificadorLog,
  NotificadorMultiple,
  NotificadorNulo,
  NotificadorWebhook
} from './adapters/notificaciones/alertas.js'
import { ServicioAuth } from './services/auth.js'
import { ServicioConsentimiento } from './services/consentimiento.js'
import { ServicioSesiones } from './services/sesiones.js'
import { ProcesadorTurnos } from './services/procesador-turnos.js'
import { ServicioRecuerdos } from './services/recuerdos.js'
import { ServicioLibro } from './services/libro.js'
import { ServicioDatos } from './services/datos.js'
import { ServicioRetencion } from './services/retencion.js'
import { ServicioBloqueoLogin } from './services/bloqueo-login.js'
import { ServicioAuditoria } from './services/auditoria.js'
import { ServicioFamilia } from './services/familia.js'
import { ContadoresMemoria } from './adapters/contadores/memoria.js'
import { ContadoresRedis } from './adapters/contadores/redis.js'

export interface Contenedor {
  env: Env
  config: Configuracion
  repos: Repositorios
  entrevistador: EntrevistadorIA
  transcriptor: Transcriptor
  almacen: AlmacenAudio
  fotos: AlmacenFotos
  cola: PuertoCola
  exportadores: Record<'html' | 'pdf', ExportadorLibro>
  notificador: NotificadorAlertas
  auth: ServicioAuth
  consentimiento: ServicioConsentimiento
  sesiones: ServicioSesiones
  procesador: ProcesadorTurnos
  recuerdos: ServicioRecuerdos
  libro: ServicioLibro
  datos: ServicioDatos
  retencion: ServicioRetencion
  bloqueoLogin: ServicioBloqueoLogin
  auditoria: ServicioAuditoria
  familia: ServicioFamilia
  contadores: AlmacenContadores
  /** Cliente Redis cuando los contadores son compartidos; null en un solo proceso. */
  redis: Redis | null
  cerrar: () => Promise<void>
}

export interface OpcionesContenedor {
  env: Env
  config: Configuracion
  repos?: Repositorios
  entrevistador?: EntrevistadorIA
  transcriptor?: Transcriptor
  almacen?: AlmacenAudio
  fotos?: AlmacenFotos
  cola?: PuertoCola
  exportadores?: Record<'html' | 'pdf', ExportadorLibro>
  notificador?: NotificadorAlertas
  redactor?: RedactorLibro
}

/**
 * Contenedor de dependencias. La única parte del sistema que conoce los
 * adaptadores concretos; servicios, rutas y frontend dependen de puertos.
 */
export function crearContenedor(opciones: OpcionesContenedor): Contenedor {
  const { env, config } = opciones
  let prisma: PrismaClient | null = null
  let repos = opciones.repos
  if (!repos) {
    if (env.REPO_MODE === 'prisma') {
      prisma = new PrismaClient()
      repos = new PrismaClientRepositorios(prisma)
    } else {
      repos = new RepositoriosMemoria()
    }
  }

  let entrevistador = opciones.entrevistador
  if (!entrevistador) {
    if (env.IA_MODE === 'demo') {
      entrevistador = new FakeDeepSeekEntrevistador()
    } else if (env.IA_PROVIDER === 'deepseek') {
      entrevistador = new DeepSeekEntrevistador({
        apiKey: env.DEEPSEEK_API_KEY ?? '',
        model: env.DEEPSEEK_MODEL,
        baseUrl: env.DEEPSEEK_BASE_URL,
        timeoutMs: config.limites.ia.timeoutMs,
        maxTokens: config.limites.ia.maxTokensRespuesta
      })
    } else if (env.IA_PROVIDER === 'tokenharbor') {
      // tokenharbor expone una API compatible con OpenAI; el mismo adaptador
      // sirve cambiando baseUrl, modelo y clave.
      entrevistador = new DeepSeekEntrevistador({
        apiKey: env.TOKENHARBOR_API_KEY ?? '',
        model: env.TOKENHARBOR_MODEL,
        baseUrl: env.TOKENHARBOR_BASE_URL,
        timeoutMs: config.limites.ia.timeoutMs,
        maxTokens: config.limites.ia.maxTokensRespuesta,
        proveedor: 'tokenharbor'
      })
    } else if (env.IA_PROVIDER === 'segundo') {
      entrevistador = new SegundoProveedorEntrevistador()
    } else {
      entrevistador = new FakeDeepSeekEntrevistador()
    }
  }

  const transcriptor =
    opciones.transcriptor ??
    (env.STT_MODE === 'whisper'
      ? new WhisperLocalTranscriptor(env.WHISPER_URL ?? 'http://localhost:8080')
      : env.STT_MODE === 'webspeech'
        ? new WebSpeechTranscriptor()
        : new DemoTranscriptor())

  const almacen =
    opciones.almacen ??
    (env.AUDIO_STORAGE === 's3'
      ? new AlmacenAudioS3({
          endpoint: env.S3_ENDPOINT ?? '',
          region: env.S3_REGION,
          bucket: env.S3_BUCKET,
          accessKey: env.S3_ACCESS_KEY ?? '',
          secretKey: env.S3_SECRET_KEY ?? ''
        })
      : new AlmacenAudioLocal(env.AUDIO_LOCAL_DIR))

  const fotos = opciones.fotos ?? new AlmacenFotosLocal(env.FOTOS_LOCAL_DIR)

  const exportadores =
    opciones.exportadores ?? {
      html: new ExportadorHtmlLibro(),
      pdf: new ExportadorPdfLibro()
    }

  const auth = new ServicioAuth(
    repos,
    env.JWT_SECRET,
    env.JWT_TTL_HOURS,
    config.limites.seguridad.enlaceDispositivoDias
  )
  const consentimiento = new ServicioConsentimiento(repos)
  const notificador = opciones.notificador ?? construirNotificador(env)
  // Los recuerdos se crean antes que el procesador: cada turno respondido deja
  // un borrador en el archivo, y el procesador necesita ese servicio.
  const recuerdos = new ServicioRecuerdos(repos, config)
  const procesador = new ProcesadorTurnos(
    repos,
    config,
    entrevistador,
    transcriptor,
    almacen,
    consentimiento,
    notificador,
    recuerdos
  )
  const libro = new ServicioLibro(repos, config, exportadores, {
    redactor: opciones.redactor ?? construirRedactor(env, config),
    fotos
  })

  let cola = opciones.cola
  if (!cola) {
    if (env.QUEUE_MODE === 'bullmq') {
      cola = new ColaBullMQ(env.REDIS_URL ?? 'redis://localhost:6379')
    } else {
      cola = new ColaMemoria({
        procesarTurno: (trabajo) => procesador.procesar(trabajo.turnoId).then(() => undefined),
        generarLibro: (trabajo) => libro.generar(trabajo.personaId).then(() => undefined)
      })
    }
  }

  const sesiones = new ServicioSesiones(repos, config, almacen, cola, consentimiento)
  const datos = new ServicioDatos(repos, config, almacen)
  const retencion = new ServicioRetencion(repos, config, almacen)
  const auditoria = new ServicioAuditoria(repos)
  const familia = new ServicioFamilia(repos)

  // Contadores de abuso: memoria con un solo proceso, Redis con varias
  // instancias (los límites por minuto usan el mismo cliente).
  let redis: Redis | null = null
  if (env.CONTADORES_MODE === 'redis' && env.REDIS_URL) {
    redis = new Redis(env.REDIS_URL, { maxRetriesPerRequest: 2 })
    redis.on('error', (error) => {
      console.error('[redis] error de conexión:', error instanceof Error ? error.message : error)
    })
  }
  const contadores: AlmacenContadores = redis
    ? new ContadoresRedis(redis)
    : new ContadoresMemoria()

  const bloqueoLogin = new ServicioBloqueoLogin(
    {
      intentosFallidos: config.limites.seguridad.loginIntentosFallidos,
      bloqueoMs: config.limites.seguridad.loginBloqueoMs,
      ventanaMs: config.limites.seguridad.loginVentanaMs
    },
    contadores,
    (error) => {
      console.error(
        '[bloqueo-login] no se pudo consultar el almacén de contadores:',
        error instanceof Error ? error.message : error
      )
    }
  )

  return {
    env,
    config,
    repos,
    entrevistador,
    transcriptor,
    almacen,
    fotos,
    cola,
    exportadores,
    notificador,
    auth,
    consentimiento,
    sesiones,
    procesador,
    recuerdos,
    libro,
    datos,
    retencion,
    bloqueoLogin,
    auditoria,
    familia,
    contadores,
    redis,
    cerrar: async () => {
      await cola?.cerrar()
      if (redis) await redis.quit()
      if (prisma) await prisma.$disconnect()
    }
  }
}

export function cargarTodo(envFuente: Record<string, string | undefined> = process.env): {
  env: Env
  config: Configuracion
} {
  const env = cargarEnv(envFuente)
  const config = cargarConfiguracion(env.CONFIG_DIR, env.ESQUEMA_RECUERDOS_PATH)
  return { env, config }
}

/**
 * Canal de aviso al familiar. En webhook se mantiene además el log: si el
 * receptor externo cae, el rastro queda igualmente en los logs del servidor.
 */
function construirNotificador(env: Env): NotificadorAlertas {
  if (env.ALERTAS_NOTIFICACION === 'webhook' && env.ALERTAS_WEBHOOK_URL) {
    return new NotificadorMultiple([
      new NotificadorWebhook({
        url: env.ALERTAS_WEBHOOK_URL,
        token: env.ALERTAS_WEBHOOK_TOKEN
      }),
      new NotificadorLog()
    ])
  }
  if (env.ALERTAS_NOTIFICACION === 'ninguno') return new NotificadorNulo()
  return new NotificadorLog()
}

/**
 * Redactor del libro. En demo (o sin proveedor real) usa la plantilla, que no
 * llama a la red y produce un capítulo legible; con proveedor real usa la IA.
 */
function construirRedactor(env: Env, config: Configuracion): RedactorLibro {
  if (env.IA_MODE === 'demo') return new RedactorPlantilla()
  const maxTokens = config.limites.libro.maxTokensNarracion
  if (env.IA_PROVIDER === 'deepseek') {
    return new RedactorIaLibro({
      apiKey: env.DEEPSEEK_API_KEY ?? '',
      model: env.DEEPSEEK_MODEL,
      baseUrl: env.DEEPSEEK_BASE_URL,
      timeoutMs: config.limites.ia.timeoutMs,
      maxTokens,
      proveedor: 'deepseek'
    })
  }
  if (env.IA_PROVIDER === 'tokenharbor') {
    return new RedactorIaLibro({
      apiKey: env.TOKENHARBOR_API_KEY ?? '',
      model: env.TOKENHARBOR_MODEL,
      baseUrl: env.TOKENHARBOR_BASE_URL,
      timeoutMs: config.limites.ia.timeoutMs,
      maxTokens,
      proveedor: 'tokenharbor'
    })
  }
  return new RedactorPlantilla()
}
