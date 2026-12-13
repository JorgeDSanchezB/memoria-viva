'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type {
  ConfiguracionPublicaDTO,
  SesionDTO,
  TurnoDTO
} from '@memoria-viva/shared'
import { api, ApiError } from '../../lib/api'
import { Icono } from '../../components/atoms/Icono'
import { Sello } from '../../components/atoms/Tarjeta'
import { usarReconocimiento, usarVoz } from '../../lib/voz'

/**
 * No todos los navegadores graban lo mismo: Safari produce mp4 y Chrome webm.
 * Se elige el primer formato que el navegador acepta, y el archivo se envía
 * con su tipo real para que el servidor no lo rechace por el MIME.
 */
const FORMATOS_GRABACION = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']

function formatoDeGrabacion(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  const soporta = (tipo: string): boolean =>
    typeof MediaRecorder.isTypeSupported === 'function'
      ? MediaRecorder.isTypeSupported(tipo)
      : false
  return FORMATOS_GRABACION.find(soporta) ?? null
}

/** El MIME del contenedor, sin parámetros: el servidor compara la lista exacta. */
function tipoLimpio(tipoCrudo: string): string {
  const tipo = (tipoCrudo || 'audio/webm').split(';')[0]!.trim().toLowerCase()
  return tipo.startsWith('audio/') ? tipo : 'audio/webm'
}

function nombreDeAudio(blob: Blob): string {
  const tipo = tipoLimpio(blob.type)
  if (tipo === 'audio/mp4') return 'turno.m4a'
  if (tipo === 'audio/ogg') return 'turno.ogg'
  if (tipo === 'audio/wav') return 'turno.wav'
  return 'turno.webm'
}

/**
 * Un "no se pudo acceder al micrófono" a secas deja a la persona sin salida.
 * Cada fallo del navegador tiene una causa distinta y una solución distinta.
 */
function mensajeDeMicro(motivo: unknown): string {
  const nombre = (motivo as { name?: string } | null)?.name ?? ''
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError') {
    return 'El navegador tiene el micrófono bloqueado para esta página. Pulsa el candado de la barra de direcciones, permite el micrófono y vuelve a intentarlo. Mientras tanto puedes escribir.'
  }
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') {
    return 'No encuentro ningún micrófono conectado. Puedes escribir tu respuesta.'
  }
  if (nombre === 'NotSupportedError') {
    // Pasa en visores incrustados y navegadores sin soporte de captura.
    return 'Este navegador no puede usar el micrófono. Abre el enlace en Chrome o Safari, o escribe tu respuesta.'
  }
  if (nombre === 'NotReadableError' || nombre === 'AbortError') {
    return 'Otro programa está usando el micrófono. Ciérralo y vuelve a intentarlo, o escribe tu respuesta.'
  }
  return 'No se pudo acceder al micrófono. Puedes escribir tu respuesta.'
}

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
  /**
   * El navegador recuerda los permisos: si alguien bloqueó el micrófono una vez,
   * no vuelve a preguntar y el botón "Hablar" falla para siempre. Se consulta el
   * estado para poder decírselo antes de que choque con el error.
   */
  const [microDenegado, setMicroDenegado] = useState(false)

  const reconocimiento = usarReconocimiento()
  const voz = usarVoz()
  const ultimaPregunta = useRef<string>('')
  const envioEnCurso = useRef(false)
  // Un turno se envía una sola vez. El reconocimiento y la grabadora terminan
  // en momentos distintos y ambos intentaban mandar lo mismo: la persona veía
  // su respuesta duplicada y el segundo envío se quedaba sin transcribir.
  const turnoEnviado = useRef(false)
  // Lo último que se intentó enviar. Si falla, "Reintentar" vuelve a mandarlo
  // en vez de recargar la página y perder lo que la persona acababa de contar.
  const ultimoEnvio = useRef<{
    texto: string | null
    audio: { blob: Blob; duracionMs: number } | null
  } | null>(null)
  const grabadora = useRef<MediaRecorder | null>(null)
  const trozos = useRef<Blob[]>([])
  const topeDuracion = useRef<number | null>(null)
  const [grabando, setGrabando] = useState(false)
  const [avisoAudio, setAvisoAudio] = useState<string | null>(null)
  /**
   * Leer la pregunta en voz alta es una ayuda, no una imposición: si hay un
   * lector de pantalla o la persona prefiere silencio, se apaga y se recuerda.
   */
  const [vozActiva, setVozActiva] = useState(true)

  useEffect(() => {
    try {
      const guardado = window.localStorage.getItem('mv_voz_activa')
      if (guardado !== null) setVozActiva(guardado !== 'no')
    } catch {
      // Almacenamiento bloqueado: se queda con el valor por defecto.
    }
  }, [])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.permissions?.query) return
    let vivo = true
    navigator.permissions
      .query({ name: 'microphone' as PermissionName })
      .then((estado) => {
        if (!vivo) return
        setMicroDenegado(estado.state === 'denied')
        estado.onchange = () => setMicroDenegado(estado.state === 'denied')
      })
      .catch(() => {
        // Navegadores que no exponen el estado del permiso: no se avisa.
      })
    return () => {
      vivo = false
    }
  }, [])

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
      // No es lo mismo un enlace roto que una red caída: si no hay conexión,
      // pedir otro enlace no arregla nada y asusta a quien lo lee.
      const sinRed = typeof navigator !== 'undefined' && navigator.onLine === false
      if (sinRed || motivo instanceof TypeError) {
        setError(
          'Parece que no hay conexión. Lo que has contado sigue guardado: inténtalo cuando vuelva la red.'
        )
        return
      }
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
  // Un turno puede quedar para revisión porque la IA falló o porque la voz no
  // llegó transcrita. Solo en el segundo caso escribir es la salida inmediata.
  const falloDeVoz = fallo && !!ultimo?.errorCodigo?.startsWith('stt_')

  useEffect(() => {
    if (falloDeVoz) setEscribiendo(true)
  }, [falloDeVoz])

  const ultimoIA = [...turnosOrdenados].reverse().find((t) => t.rol === 'ia')
  const ultimoUsuario = [...turnosOrdenados].reverse().find((t) => t.rol === 'usuaria')
  const pregunta = ultimoIA?.texto ?? 'Hola, ¿empezamos a conversar?'
  const cierreSugerido = ultimo?.sugerenciaCierre || ultimoIA?.sugerenciaCierre || false

  useEffect(() => {
    if (pregunta && pregunta !== ultimaPregunta.current) {
      ultimaPregunta.current = pregunta
      if (vozActiva) voz.hablar(pregunta)
    }
  }, [pregunta, voz, vozActiva])

  const cambiarVoz = (): void => {
    const siguiente = !vozActiva
    setVozActiva(siguiente)
    try {
      window.localStorage.setItem('mv_voz_activa', siguiente ? 'si' : 'no')
    } catch {
      // Sin almacenamiento: solo cambia para esta visita.
    }
    if (!siguiente) {
      voz.parar()
    } else if (pregunta) {
      voz.hablar(pregunta)
    }
  }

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
      if (turnoEnviado.current) return
      turnoEnviado.current = true
      envioEnCurso.current = true
      ultimoEnvio.current = { texto: textoEnvio, audio }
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
          formulario.set('audio', audio.blob, nombreDeAudio(audio.blob))
          formulario.set('duracionMs', String(Math.round(audio.duracionMs)))
        }
        const respuesta = await api<{ turno: TurnoDTO; sesion: SesionDTO }>(
          `/api/v1/ella/sesiones/${sesion.id}/turnos`,
          { metodo: 'POST', formulario }
        )
        if (respuesta.sesion && respuesta.sesion.id !== sesion.id) {
          // La conversación anterior caducó. El turno ya está guardado en una
          // nueva: se adopta en silencio, sin pedirle nada a la persona.
          setSesion(respuesta.sesion)
          setCerrada(false)
          setTurnos([respuesta.turno])
        } else {
          setTurnos((previos) =>
            [...previos, respuesta.turno].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          )
        }
        ultimoEnvio.current = null
        setTexto('')
        setEscribiendo(false)
        reconocimiento.reiniciarTexto()
      } catch (motivo) {
        // Si no llegó a guardarse, el turno vuelve a estar disponible.
        turnoEnviado.current = false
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

  const reintentar = useCallback((): void => {
    const intento = ultimoEnvio.current
    if (!sesion || !intento) {
      void cargar()
      return
    }
    turnoEnviado.current = false
    void enviar(intento.texto, intento.audio)
  }, [cargar, enviar, sesion])

  useEffect(() => {
    if (!reconocimiento.activo && reconocimiento.texto && !envioEnCurso.current) {
      const termino = grabadora.current?.state === 'inactive' || !grabadora.current
      if (termino) void enviar(reconocimiento.texto, null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reconocimiento.activo, reconocimiento.texto])

  const iniciarGrabacion = async (): Promise<boolean> => {
    turnoEnviado.current = false
    if (!navigator.mediaDevices?.getUserMedia) {
      setAudioError(
        'Este navegador no deja usar el micrófono desde esta dirección. Abre la conversación en https o en localhost, o escribe tu respuesta.'
      )
      return false
    }
    let flujo: MediaStream
    try {
      flujo = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (motivo) {
      // Deja rastro para poder diagnosticar sin adivinar.
      console.warn('[micro] no se pudo abrir:', (motivo as { name?: string })?.name ?? motivo)
      setAudioError(mensajeDeMicro(motivo))
      return false
    }
    try {
      // 32 kbps es suficiente para voz y mantiene el audio muy por debajo del
      // límite de tamaño aunque la persona hable varios minutos.
      const formato = formatoDeGrabacion()
      const recorder = formato
        ? new MediaRecorder(flujo, { audioBitsPerSecond: 32000, mimeType: formato })
        : new MediaRecorder(flujo, { audioBitsPerSecond: 32000 })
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
        // El tipo se toma del grabador: forzar webm cuando el navegador grabó
        // mp4 hacía que el servidor recibiera un archivo que no era lo que decía.
        const blob = new Blob(trozos.current, { type: tipoLimpio(recorder.mimeType) })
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
      return true
    } catch {
      flujo.getTracks().forEach((track) => track.stop())
      setAudioError('El navegador no puede grabar audio. Puedes escribir tu respuesta.')
      return false
    }
  }

  const alternarHablar = async (): Promise<void> => {
    if (reconocimiento.activo || grabando) {
      reconocimiento.parar()
      if (grabadora.current?.state === 'recording') grabadora.current.stop()
      setGrabando(false)
      return
    }
    setAvisoAudio(null)
    setAudioError(null)
    const microAbierto = await iniciarGrabacion()
    if (!microAbierto) {
      // Sin micrófono no se finge escuchar: se pasa a escribir, que sí funciona.
      setEscribiendo(true)
      return
    }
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
    if (falloDeVoz)
      return 'No he podido entender tu voz, pero el audio está guardado. Escribe lo que querías contar y seguimos.'
    if (fallo)
      return 'No he podido preparar la siguiente pregunta. Tu respuesta está guardada. Puedes reintentarlo o cerrar.'
    return ''
  })()

  const escuchando = reconocimiento.activo || grabando

  return (
    <div className="ella sala relative flex min-h-dvh flex-col">
      <span className="arco" aria-hidden="true" />

      <header className="entra relative z-10 mx-auto w-full max-w-[680px] px-5 pb-1 pt-5">
        <div className="flex items-center gap-3.5">
          <Sello nombre={nombre} tamano={54} />
          <div className="min-w-0">
            <p className="text-[24px] leading-tight text-tintaSuave">Conversación de hoy</p>
            <p className="text-balance font-display text-[27px] font-semibold leading-[1.1] text-tinta">
              {nombre}
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {config?.demo ? (
            <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-doradoClaro bg-[#F7EDD8] px-3 py-1 text-[24px] font-bold leading-tight text-ambar">
              <span className="punto punto--ambar" aria-hidden="true" />
              Modo demo
            </span>
          ) : null}
          <button
            type="button"
            aria-pressed={vozActiva}
            onClick={cambiarVoz}
            className="boton whitespace-nowrap border border-lineaFuerte bg-transparent px-3 text-[24px] text-tintaSuave hover:border-tinta hover:text-tinta"
            title={vozActiva ? 'Silenciar la lectura en voz alta' : 'Leer las preguntas en voz alta'}
          >
            <Icono nombre="altavoz" tamano={22} />
            <span>{vozActiva ? 'Voz sí' : 'Voz no'}</span>
          </button>
        </div>
      </header>

      <main
        id="contenido"
        className="relative z-10 mx-auto flex min-h-0 w-full max-w-[680px] flex-1 flex-col items-center overflow-y-auto px-5 pb-6 pt-4 text-center"
      >
        {/* `my-auto` centra sin recortar: con `justify-center` y contenido más
            alto que el hueco, la primera línea se vuelve inalcanzable. */}
        <div className="my-auto flex w-full flex-col items-center gap-4">
        {error ? (
          <div
            role="alert"
            className="w-full max-w-md rounded-2xl border border-[#E7C4C0] border-l-[3px] border-l-error bg-[#F9EAE8] p-4 text-left"
          >
            <p className="text-[24px] font-semibold leading-snug text-error">{error}</p>
            <button
              type="button"
              onClick={reintentar}
              disabled={enviando}
              className="boton boton--secundario mt-3 min-h-[64px] border-error/50 px-5 text-[24px] text-error"
            >
              {enviando ? 'Enviando…' : 'Reintentar'}
            </button>
          </div>
        ) : null}

        {acompanado ? (
          <p className="w-full max-w-md rounded-2xl border border-[#C9DED1] border-l-[3px] border-l-teal bg-tealClaro/80 p-4 text-left text-[24px] leading-snug text-teal">
            Modo acompañado. Pasa el dispositivo a {nombre}. Cuando termine, pulsa
            &quot;Devolver&quot;.
          </p>
        ) : null}

        {!cerrada ? (
          <>
            <p className="relative text-[24px] leading-tight text-tintaSuave">
              La entrevistadora pregunta
            </p>
            <h1 aria-live="polite" className="relative max-w-[20ch]">
              {pregunta}
            </h1>
            <span className="filete w-24" aria-hidden="true">
              <span />
            </span>
            {escuchando ? (
              <p role="status" className="texto-secundario flex items-center gap-3">
                <span className="flex items-end gap-1" aria-hidden="true">
                  <span className="onda-barra" />
                  <span className="onda-barra onda-barra--dos" />
                  <span className="onda-barra onda-barra--tres" />
                </span>
                Te escucho…
              </p>
            ) : null}
            {estadoTexto ? (
              <p role="status" className="texto-secundario">
                {estadoTexto}
              </p>
            ) : null}
            {ultimoUsuario?.transcripcion ? (
              <p className="dicho w-full max-w-md px-4 py-3 text-left text-[24px] leading-snug text-tinta">
                <span className="mb-1 block text-[20px] font-bold uppercase tracking-[0.1em] text-terracota">
                  Lo que contaste
                </span>
                Dijiste: {ultimoUsuario.transcripcion}
              </p>
            ) : null}
            {audioError ? (
              <p role="alert" className="text-[24px] font-semibold text-error">
                {audioError}
              </p>
            ) : null}
            {avisoAudio ? (
              <p role="status" className="text-[24px] text-tintaSuave">
                {avisoAudio}
              </p>
            ) : null}
          </>
        ) : (
          <div className="space-y-4">
            <h1>Hemos terminado por hoy.</h1>
            <span className="filete mx-auto w-24" aria-hidden="true">
              <span />
            </span>
            <p className="texto-secundario mx-auto max-w-[26ch]">
              Gracias por contarme tu historia. Puedes volver cuando quieras.
            </p>
          </div>
        )}
        </div>
      </main>

      <footer className="pie-seguro relative z-10 mt-auto border-t border-linea/80 bg-papelAlto/85 backdrop-blur-sm">
        <div className="mx-auto w-full max-w-[680px] px-4 pt-4">
          {microDenegado && !cerrada ? (
            <p
              role="status"
              className="mb-3 rounded-xl border border-[#E7C4C0] border-l-[3px] border-l-error bg-[#F9EAE8] p-3 text-left text-[24px] leading-snug text-error"
            >
              El micrófono está bloqueado en este navegador. Pulsa el candado de la barra de
              direcciones y permítelo. Si no, puedes escribir tu respuesta.
            </p>
          ) : null}
          {!cerrada ? (
            escribiendo && !confirmandoCierre ? (
              /* Escribir no añade un panel debajo de los mandos: los sustituye.
                 Si se sumaran, el botón de enviar quedaría fuera de pantalla. */
              <form
                className="space-y-2.5"
                onSubmit={(evento) => {
                  evento.preventDefault()
                  if (!texto.trim()) return
                  turnoEnviado.current = false
                  void enviar(texto.trim(), null)
                }}
              >
                <label className="block text-[24px] font-semibold leading-tight text-tinta" htmlFor="respuesta">
                  Escribe tu respuesta
                </label>
                <textarea
                  id="respuesta"
                  value={texto}
                  onChange={(evento) => setTexto(evento.target.value)}
                  className="campo min-h-[96px] resize-none text-[24px]"
                />
                <button
                  type="submit"
                  data-accion-primaria
                  disabled={enviando || !texto.trim() || !sesion}
                  className="boton boton--primario w-full px-6"
                >
                  <Icono nombre="flecha" tamano={26} />
                  <span>Enviar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEscribiendo(false)}
                  className="boton boton--secundario w-full px-4 text-[24px]"
                >
                  Volver a hablar
                </button>
              </form>
            ) : (
            <>
              <button
                type="button"
                data-accion-primaria
                onClick={() => void alternarHablar()}
                disabled={enviando || pendiente || confirmandoCierre || !sesion}
                aria-pressed={escuchando}
                className={`boton relative w-full overflow-hidden px-6 ${
                  escuchando ? 'boton--grabando' : 'boton--primario'
                }`}
              >
                <Icono nombre={escuchando ? 'parar' : 'micro'} tamano={28} />
                <span>{escuchando ? 'Parar' : 'Hablar'}</span>
              </button>

              {!confirmandoCierre ? (
                <div className="acciones-ella mt-3">
                  <button
                    type="button"
                    onClick={() => voz.hablar(pregunta)}
                    className="boton"
                  >
                    <Icono nombre="repetir" tamano={24} />
                    <span>Repetir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEscribiendo((v) => !v)}
                    aria-pressed={escribiendo}
                    className="boton"
                  >
                    <Icono nombre="teclado" tamano={24} />
                    <span>Escribir</span>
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
                    className="boton"
                  >
                    <Icono nombre="personas" tamano={24} />
                    <span>{acompanado ? 'Devolver' : 'Acompañar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmandoCierre(true)
                      voz.hablar(
                        '¿Quieres cerrar la conversación? Pulsa Sí, cerrar, para confirmar.'
                      )
                    }}
                    className="boton"
                  >
                    <Icono nombre="salir" tamano={24} />
                    <span>Cerrar</span>
                  </button>
                </div>
              ) : null}

              {confirmandoCierre ? (
                <div className="mt-3 rounded-2xl border border-doradoClaro border-l-[3px] border-l-dorado bg-[#FBF3E2] p-4">
                  <p className="text-[24px] font-semibold leading-snug text-ambar">
                    ¿Quieres cerrar la conversación?
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmandoCierre(false)
                        void cerrarSesion()
                      }}
                      className="boton boton--secundario border-error/50 px-3 text-[24px] text-error"
                    >
                      Sí, cerrar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmandoCierre(false)}
                      className="boton boton--secundario px-3 text-[24px]"
                    >
                      Seguir
                    </button>
                  </div>
                </div>
              ) : null}

              {cierreSugerido && !confirmandoCierre ? (
                <button
                  type="button"
                  onClick={() => void cerrarSesion()}
                  className="boton boton--secundario mt-3 w-full border-terracota/40 bg-terracotaClaro/60 px-4 text-[24px] text-terracota"
                >
                  Cerrar y descansar
                </button>
              ) : null}
            </>
            )
          ) : (
            <button
              type="button"
              data-accion-primaria
              onClick={() => void iniciarNueva()}
              className="boton boton--primario w-full px-6"
            >
              <Icono nombre="flecha" tamano={26} />
              <span>Nueva conversación</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}
