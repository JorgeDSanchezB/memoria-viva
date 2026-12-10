'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export function usarVoz() {
  const soportado = typeof window !== 'undefined' && 'speechSynthesis' in window
  const [hablando, setHablando] = useState(false)
  const hablandoRef = useRef(false)

  const hablar = useCallback(
    (texto: string, rate = 0.9) => {
      if (!soportado) return
      window.speechSynthesis.cancel()
      const utterance = new SpeechSynthesisUtterance(texto)
      utterance.lang = 'es-ES'
      utterance.rate = rate
      const voces = window.speechSynthesis.getVoices()
      const espanola = voces.find((v) => v.lang.toLowerCase().startsWith('es'))
      if (espanola) utterance.voice = espanola
      utterance.onstart = () => {
        hablandoRef.current = true
        setHablando(true)
      }
      utterance.onend = () => {
        hablandoRef.current = false
        setHablando(false)
      }
      utterance.onerror = () => {
        hablandoRef.current = false
        setHablando(false)
      }
      window.speechSynthesis.speak(utterance)
    },
    [soportado]
  )

  const parar = useCallback(() => {
    if (soportado) window.speechSynthesis.cancel()
    hablandoRef.current = false
    setHablando(false)
  }, [soportado])

  useEffect(() => {
    return () => {
      if (soportado) window.speechSynthesis.cancel()
    }
  }, [soportado])

  return { hablar, parar, soportado, hablando }
}

type Reconocimiento = {
  continuous: boolean
  interimResults: boolean
  lang: string
  start: () => void
  stop: () => void
  onresult: ((evento: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((evento: { error?: string }) => void) | null
  onend: (() => void) | null
}

export function usarReconocimiento() {
  const [activo, setActivo] = useState(false)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState<string | null>(null)
  const instancia = useRef<Reconocimiento | null>(null)

  const soportado =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition
    )

  const crear = (): Reconocimiento | null => {
    if (!soportado) return null
    const ctor =
      (window as unknown as { SpeechRecognition?: new () => Reconocimiento }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => Reconocimiento })
        .webkitSpeechRecognition
    if (!ctor) return null
    const reconocimiento = new ctor()
    reconocimiento.continuous = false
    reconocimiento.interimResults = true
    reconocimiento.lang = 'es-ES'
    reconocimiento.onresult = (evento) => {
      let acumulado = ''
      for (let i = 0; i < evento.results.length; i += 1) {
        acumulado += evento.results[i][0]?.transcript ?? ''
      }
      setTexto(acumulado.trim())
    }
    reconocimiento.onerror = (evento) => {
      setError(evento.error ?? 'No se pudo escuchar.')
      setActivo(false)
    }
    reconocimiento.onend = () => setActivo(false)
    return reconocimiento
  }

  const iniciar = useCallback(() => {
    setError(null)
    setTexto('')
    const reconocimiento = instancia.current ?? crear()
    if (!reconocimiento) {
      setError('Este navegador no permite el reconocimiento de voz. Usa el teclado.')
      return
    }
    instancia.current = reconocimiento
    try {
      reconocimiento.start()
      setActivo(true)
    } catch {
      // Ya estaba activo: se ignora para no romper la conversación.
    }
  }, [soportado])

  const parar = useCallback(() => {
    instancia.current?.stop()
    setActivo(false)
  }, [])

  useEffect(() => {
    return () => instancia.current?.stop()
  }, [])

  return { activo, texto, error, soportado, iniciar, parar, reiniciarTexto: () => setTexto('') }
}
