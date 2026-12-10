'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, ApiError } from '../../../lib/api'
import { Boton } from '../../../components/atoms/Boton'
import { Icono } from '../../../components/atoms/Icono'
import { MarcoAcceso } from '../../../components/organisms/MarcoAcceso'

export default function PaginaRegistro() {
  const router = useRouter()
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)

  const registrar = async (evento: React.FormEvent): Promise<void> => {
    evento.preventDefault()
    setCargando(true)
    setError(null)
    try {
      await api('/api/v1/auth/registro', {
        metodo: 'POST',
        cuerpo: { nombre, email, password }
      })
      router.push('/admin')
    } catch (motivo) {
      setError(
        motivo instanceof ApiError
          ? motivo.message
          : 'No se pudo crear la cuenta. Inténtalo de nuevo.'
      )
    } finally {
      setCargando(false)
    }
  }

  return (
    <>
      <MarcoAcceso
      titulo="Crear la cuenta de la familia"
      entrada="Solo la primera cuenta se crea desde aquí. Después, el acceso se pide a quien administra el panel."
    >
      <form onSubmit={registrar} className="papel-alto papel-alto--destacado p-6">
        <div>
          <label className="etiqueta-campo" htmlFor="nombre">
            Tu nombre
          </label>
          <input
            id="nombre"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className="campo"
            autoComplete="name"
            required
            minLength={2}
          />
        </div>
        <div className="mt-4">
          <label className="etiqueta-campo" htmlFor="email">
            Correo electrónico
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="campo"
            autoComplete="username"
            required
          />
        </div>
        <div className="mt-4">
          <label className="etiqueta-campo" htmlFor="password">
            Contraseña
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="campo"
            autoComplete="new-password"
            required
            minLength={10}
            aria-describedby="ayuda-password"
          />
          <p id="ayuda-password" className="ayuda-campo">
            Al menos 10 caracteres.
          </p>
        </div>
        {error ? (
          <p
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-[#E7C4C0] bg-[#F9EAE8] p-3 text-[17px] font-bold text-error"
          >
            <Icono nombre="nube" tamano={20} className="mt-0.5 shrink-0" />
            {error}
          </p>
        ) : null}
        <Boton
          variante="primario"
          grande
          className="mt-5 w-full"
          type="submit"
          disabled={cargando}
        >
          {cargando ? 'Creando…' : 'Crear cuenta'}
        </Boton>
      </form>
      <p className="mt-6 text-[17px] text-tintaSuave">
        ¿Ya tienes cuenta?{' '}
        <Link
          href="/admin/login"
          className="font-bold text-teal underline decoration-terracota/50 decoration-2 underline-offset-4 hover:decoration-terracota"
        >
          Entrar
        </Link>
      </p>
    </MarcoAcceso>
    </>
  )
}
