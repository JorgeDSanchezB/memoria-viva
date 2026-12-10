'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  ConfiguracionPublicaDTO,
  SesionDTO,
  TurnoDTO
} from '@memoria-viva/shared'
import { api, ApiError } from '../../lib/api'
import { usarReconocimiento, usarVoz } from '../../lib/voz'

export default function PaginaElla() {
  const [config, setConfig] = useState<ConfiguracionPublicaDTO | null>(null)
  const [sesion, setSesion] = useState<SesionDTO | null>(null)
  const [turnos, setTurnos] = useState<TurnoDTO[]>([])
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [escribiendo, setEscribiendo] = useState(false)
  const [texto, setTexto] = useState('')
  const [acompanado, setAcompanado] = useState(false)
  const [cerrada, setCerrada] = useState(false)
  const [confirmandoCierre, setConfirmandoCierre] = useState(false)
  const [audioError, setAudioError] = useState<string | null>(null)

  const reconocimiento = usarReconocimiento()
  const voz = usarVoz()
  const ultimaPregunta = useRef<string>('')
  const envioEnCurso = useRef(false)
  const grabadora = useRef<MediaRecorder | null>(null)
  const trozos = useRef<Blob[]>([])
  const topeDuracion = useRef<number | null>(null)
  const [grabando, setGrabando] = useState(false)
  const [avisoAudio, setAvisoAudio] = useState<string | null>(null)

  const maxDuracionTurnoMs = config?.limites.maxDuracionTurnoMs ?? 60000
  const maxBytesAudio = config?.limites.maxBytesAudio ?? 5 * 1024 * 1024

  useEffect(() => {
    return () => {
      if (topeDuracion.current !== null) window.clearTimeout(topeDuracion.current)
    }
  }, [])

  const cargar = useCallback(async () => {
    setError(null)
    try {
      const configuracion = await api<ConfiguracionPublicaDTO>('/api/v1/ella/config')
      setConfig(configuracion)
      const respuestaSesion = await api<{ sesion: SesionDTO | null }>('/api/v1/ella/sesion')
      let sesionActual = respuestaSesion.sesion
      if (!sesionActual) {
        const creada = await api<{ sesion: SesionDTO }>('/api/v1/ella/sesiones', {
          metodo: 'POST'
        })
        sesionActual = creada.sesion
      }
      setSesion(sesionActual)
      setCerrada(sesionActual.estado === 'cerrada')
      const lista = await api<{ items: TurnoDTO[] }>(
        `/api/v1/ella/sesiones/${sesionActual.id}/turnos?limit=50`
      )
      setTurnos(
        [...lista.items].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      )
    } catch (motivo) {
      setError(
        motivo instanceof ApiError && motivo.status !== 401
          ? motivo.message
          : 'Este enlace no es válido. Pide a tu familia un enlace nuevo.'
      )
    }
  }, [])

  // El enlace del móvil llega en `?t=`. Se canjea por una cookie HttpOnly y se
  // borra de la barra de direcciones (y del historial) en el mismo paso.
  useEffect(() => {
    let vivo = true
    const arrancar = async (): Promise<void> => {
      const parametros = new URLSearchParams(window.location.search)
      const deUrl = parametros.get('t')
      if (deUrl) {
        parametros.delete('t')
        const resto = parametros.toString()
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${resto ? `?${resto}` : ''}`
        )
        try {
          await api('/api/v1/ella/enlace', { metodo: 'POST', cuerpo: { token: deUrl } })
        } catch (motivo) {
          if (!vivo) return
          setError(
            motivo instanceof ApiError
              ? motivo.message
              : 'Este enlace no es válido. Pide a tu familia un enlace nuevo.'
          )
          return
        }
      }
      if (vivo) await cargar()
    }
    void arrancar()
    return () => {
      vivo = false
    }
  }, [cargar])

  const turnosOrdenados = useMemo(
    () => [...turnos].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    [turnos]
  )
  const ultimo = turnosOrdenados[turnosOrdenados.length - 1]
  const pendiente =
    !!ultimo &&
    ultimo.rol === 'usuaria' &&
    (ultimo.estado === 'recibido' || ultimo.estado === 'transcribiendo')
  const fallo =
    !!ultimo && ultimo.rol === 'usuaria' && ultimo.estado === 'requiere_revision'
  const ultimoIA = [...turnosOrdenados].reverse().find((t) => t.rol === 'ia')
  const ultimoUsuario = [...turnosOrdenados].reverse().find((t) => t.rol === 'usuaria')
  const pregunta = ultimoIA?.texto ?? 'Hola, ¿empezamos a conversar?'
  const cierreSugerido = ultimo?.sugerenciaCierre || ultimoIA?.sugerenciaCierre || false

  useEffect(() => {
    if (pregunta && pregunta !== ultimaPregunta.current) {
      ultimaPregunta.current = pregunta
      voz.hablar(pregunta)
    }
  }, [pregunta, voz])

  useEffect(() => {
    if (!pendiente || !sesion) return
    const intervalo = window.setInterval(async () => {
      try {
        const lista = await api<{ items: TurnoDTO[] }>(
          `/api/v1/ella/sesiones/${sesion.id}/turnos?limit=50`
        )
        setTurnos([...lista.items].sort((a, b) => a.createdAt.localeCompare(b.createdAt)))
      } catch {
        // Se reintenta en el siguiente ciclo; la conversación no se bloquea.
      }
    }, 1500)
    return () => window.clearInterval(intervalo)
  }, [pendiente, sesion])

  const enviar = useCallback(
    async (
      textoEnvio: string | null,
      audio: { blob: Blob; duracionMs: number } | null = null
    ) => {
      if (!sesion || envioEnCurso.current) return
      if (!textoEnvio && !audio) return
      envioEnCurso.current = true
      setEnviando(true)
      setError(null)
      setAudioError(null)
      try {
        // El audio viaja como binario dentro de multipart/form-data: no se
        // convierte a base64 ni se mete en el JSON, así una respuesta larga
        // no supera el límite del cuerpo JSON.
        const formulario = new FormData()
        if (textoEnvio) formulario.set('texto', textoEnvio)
        if (audio) {
          formulario.set('audio', audio.blob, 'turno.webm')
          formulario.set('duracionMs', String(Math.round(audio.duracionMs)))
        }
        const respuesta = await api<{ turno: TurnoDTO }>(
          `/api/v1/ella/sesiones/${sesion.id}/turnos`,
          { metodo: 'POST', formulario }
        )
        setTurnos((previos) =>
          [...previos, respuesta.turno].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        )
        setTexto('')
        setEscribiendo(false)
        reconocimiento.reiniciarTexto()
      } catch (motivo) {
        setError(
          motivo instanceof ApiError
            ? motivo.message
            : 'No se pudo enviar tu respuesta. Inténtalo de nuevo.'
        )
      } finally {
        envioEnCurso.current = false
        setEnviando(false)
      }
    },
    [sesion, reconocimiento]
  )

  useEffect(() => {
    if (!reconocimiento.activo && reconocimiento.texto && !envioEnCurso.current) {
      const termino = grabadora.current?.state === 'inactive' || !grabadora.current
      if (termino) void enviar(reconocimiento.texto, null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reconocimiento.activo, reconocimiento.texto])

  const iniciarGrabacion = async (): Promise<void> => {
    if (!navigator.mediaDevices?.getUserMedia) return
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({ audio: true })
      // 32 kbps es suficiente para voz y mantiene el audio muy por debajo del
      // límite de tamaño aunque la persona hable varios minutos.
      const recorder = new MediaRecorder(flujo, { audioBitsPerSecond: 32000 })
      trozos.current = []
      const inicio = Date.now()
      recorder.ondataavailable = (evento) => {
        if (evento.data.size > 0) trozos.current.push(evento.data)
      }
      recorder.onstop = async () => {
        if (topeDuracion.current !== null) {
          window.clearTimeout(topeDuracion.current)
          topeDuracion.current = null
        }
        flujo.getTracks().forEach((track) => track.stop())
        const duracionMs = Date.now() - inicio
        const blob = new Blob(trozos.current, { type: 'audio/webm' })
        if (blob.size === 0) return
        if (blob.size > maxBytesAudio) {
          setAudioError(
            'La grabación es muy larga. Prueba a responder en trozos más cortos o escribe tu respuesta.'
          )
          return
        }
        if (reconocimiento.texto) {
          void enviar(reconocimiento.texto, { blob, duracionMs })
        } else {
          void enviar(null, { blob, duracionMs })
        }
      }
      recorder.start()
      grabadora.current = recorder
      setGrabando(true)
      // Tope de duración: se para sola y envía lo grabado, sin perder nada.
      topeDuracion.current = window.setTimeout(() => {
        if (grabadora.current?.state === 'recording') {
          grabadora.current.stop()
          reconocimiento.parar()
          setGrabando(false)
          setAvisoAudio('Hemos parado la grabación para no perder lo que has contado.')
        }
      }, maxDuracionTurnoMs)
    } catch {
      setAudioError('No se pudo acceder al micrófono. Puedes escribir tu respuesta.')
    }
  }

  const alternarHablar = (): void => {
    if (reconocimiento.activo || grabando) {
      reconocimiento.parar()
      if (grabadora.current?.state === 'recording') grabadora.current.stop()
      setGrabando(false)
      return
    }
    setAvisoAudio(null)
    void iniciarGrabacion()
    reconocimiento.iniciar()
  }

  const cerrarSesion = async (): Promise<void> => {
    if (!sesion) return
    try {
      const respuesta = await api<{ sesion: SesionDTO }>(
        `/api/v1/ella/sesiones/${sesion.id}/cerrar`,
        { metodo: 'POST' }
      )
      setSesion(respuesta.sesion)
      setCerrada(true)
      voz.hablar('Hemos terminado por hoy. Gracias por contarme tu historia.')
    } catch {
      setError('No se pudo cerrar la sesión. Inténtalo de nuevo.')
    }
  }

  const iniciarNueva = async (): Promise<void> => {
    try {
      const respuesta = await api<{ sesion: SesionDTO }>('/api/v1/ella/sesiones', {
        metodo: 'POST'
      })
      setSesion(respuesta.sesion)
      setCerrada(false)
      setTurnos([])
      await cargar()
    } catch {
      setError('No se pudo abrir una nueva conversación.')
    }
  }

  const nombre = config?.persona.nombre ?? 'Tu familiar'
  const estadoTexto = (() => {
    if (enviando) return 'Guardando tu respuesta…'
    if (pendiente && !fallo) return 'Reconociendo tu voz y preparando la siguiente pregunta…'
    if (fallo)
      return 'No he podido preparar la siguiente pregunta. Tu respuesta está guardada. Puedes reintentarlo o cerrar.'
    return ''
  })()

  return (
    <div className="ella flex h-dvh flex-col overflow-hidden bg-crema">
      <header className="border-b border-stone-200 bg-white px-4 py-3">
        <div className="flex flex-col items-start gap-1">
          <p className="text-[24px] font-bold leading-tight">{nombre}</p>
          {config?.demo ? (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-[24px] font-semibold leading-tight text-amber-900">
              Modo demo
            </span>
          ) : null}
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col justify-center gap-4 overflow-hidden px-4 py-3">
        {error ? (
          <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4">
            <p className="text-[24px] font-semibold text-error">{error}</p>
            <button
              type="button"
              onClick={() => void cargar()}
              className="mt-3 min-h-[64px] rounded-2xl bg-error px-4 text-[24px] font-semibold text-white"
            >
              Reintentar
            </button>
          </div>
        ) : null}

        {acompanado ? (
          <p className="rounded-2xl bg-tealClaro p-3 text-[24px] text-teal">
            Modo acompañado. Pasa el dispositivo a {nombre}. Cuando termine, pulsa &quot;Devolver&quot;.
          </p>
        ) : null}

        {!cerrada ? (
          <>
            <p className="texto-secundario">La entrevistadora pregunta</p>
            <h1 aria-live="polite">{pregunta}</h1>
            {estadoTexto ? (
              <p role="status" className="texto-secundario">
                {estadoTexto}
              </p>
            ) : null}
            {ultimoUsuario?.transcripcion ? (
              <p className="rounded-2xl bg-white p-3 text-[24px] text-stone-700">
                Dijiste: {ultimoUsuario.transcripcion}
              </p>
            ) : null}
            {audioError ? (
              <p role="alert" className="text-[24px] text-error">
                {audioError}
              </p>
            ) : null}
            {avisoAudio ? (
              <p role="status" className="text-[24px] text-stone-700">
                {avisoAudio}
              </p>
            ) : null}
          </>
        ) : (
          <div className="space-y-4">
            <h1>Hemos terminado por hoy.</h1>
            <p className="texto-secundario">Gracias por contarme tu historia. Puedes volver cuando quieras.</p>
          </div>
        )}
      </main>

      <footer className="space-y-3 border-t border-stone-200 bg-white px-4 py-3">
        {!cerrada ? (
          <>
            <button
              type="button"
              data-accion-primaria
              onClick={alternarHablar}
              disabled={enviando || pendiente}
              className="flex min-h-[64px] w-full items-center justify-center rounded-2xl bg-teal px-6 text-[28px] font-bold text-white hover:bg-[#0b3f27] disabled:opacity-60"
            >
              {reconocimiento.activo || grabando ? 'Parar' : 'Hablar'}
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => voz.hablar(pregunta)}
                className="min-h-[64px] rounded-2xl border-2 border-tinta px-3 text-[24px] font-semibold"
              >
                Repetir
              </button>
              <button
                type="button"
                onClick={() => setEscribiendo((v) => !v)}
                className="min-h-[64px] rounded-2xl border-2 border-tinta px-3 text-[24px] font-semibold"
              >
                Escribir
              </button>
              <button
                type="button"
                onClick={() => {
                  setAcompanado((v) => {
                    const siguiente = !v
                    if (!siguiente) voz.hablar('Puedes devolver el dispositivo a tu familiar.')
                    return siguiente
                  })
                }}
                aria-pressed={acompanado}
                className="min-h-[64px] rounded-2xl border-2 border-tinta px-3 text-[24px] font-semibold"
              >
                {acompanado ? 'Devolver' : 'Acompañar'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmandoCierre(true)
                  voz.hablar('¿Quieres cerrar la conversación? Pulsa Sí, cerrar, para confirmar.')
                }}
                className="min-h-[64px] rounded-2xl border-2 border-tinta px-3 text-[24px] font-semibold"
              >
                Cerrar
              </button>
            </div>
            {confirmandoCierre ? (
              <div className="rounded-2xl bg-amber-50 p-3">
                <p className="text-[24px] font-semibold text-amber-900">
                  ¿Quieres cerrar la conversación?
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmandoCierre(false)
                      void cerrarSesion()
                    }}
                    className="min-h-[64px] rounded-2xl bg-amber-900 px-3 text-[24px] font-semibold text-white"
                  >
                    Sí, cerrar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmandoCierre(false)}
                    className="min-h-[64px] rounded-2xl border-2 border-tinta px-3 text-[24px] font-semibold"
                  >
                    Seguir
                  </button>
                </div>
              </div>
            ) : null}
            {cierreSugerido ? (
              <button
                type="button"
                onClick={() => void cerrarSesion()}
                className="min-h-[64px] w-full rounded-2xl bg-amber-100 px-4 text-[24px] font-semibold text-amber-900"
              >
                Cerrar y descansar
              </button>
            ) : null}
            {escribiendo ? (
              <form
                className="space-y-2"
                onSubmit={(evento) => {
                  evento.preventDefault()
                  if (texto.trim()) void enviar(texto.trim(), null)
                }}
              >
                <label className="block text-[24px] font-semibold" htmlFor="respuesta">
                  Escribe tu respuesta
                </label>
                <textarea
                  id="respuesta"
                  value={texto}
                  onChange={(evento) => setTexto(evento.target.value)}
                  className="min-h-[96px] w-full rounded-2xl border-2 border-tinta p-3 text-[24px]"
                />
                <button
                  type="submit"
                  className="min-h-[64px] w-full rounded-2xl border-2 border-tinta px-4 text-[24px] font-semibold"
                >
                  Enviar
                </button>
              </form>
            ) : null}
          </>
        ) : (
          <button
            type="button"
            data-accion-primaria
            onClick={() => void iniciarNueva()}
            className="min-h-[64px] w-full rounded-2xl bg-teal px-6 text-[28px] font-bold text-white"
          >
            Nueva conversación
          </button>
        )}
      </footer>
    </div>
  )
}
