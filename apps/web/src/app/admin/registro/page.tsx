'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, ApiError, guardarTokenAdmin } from '../../../lib/api'
import { Boton } from '../../../components/atoms/Boton'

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
      const respuesta = await api<{ token: string }>('/api/v1/auth/registro', {
        metodo: 'POST',
        cuerpo: { nombre, email, password }
      })
      guardarTokenAdmin(respuesta.token)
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
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
      <h1 className="text-[32px] font-bold text-teal">Crear la cuenta de la familia</h1>
      <p className="text-[18px] text-stone-600">
        Solo la primera cuenta se crea desde aquí. Después, el acceso se pide a quien
        administra el panel.
      </p>
      <form
        onSubmit={registrar}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5"
      >
        <div>
          <label className="block text-[18px] font-semibold" htmlFor="nombre">
            Tu nombre
          </label>
          <input
            id="nombre"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className="mt-1 min-h-[56px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
            autoComplete="name"
            required
            minLength={2}
          />
        </div>
        <div>
          <label className="block text-[18px] font-semibold" htmlFor="email">
            Correo electrónico
          </label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 min-h-[56px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
            autoComplete="username"
            required
          />
        </div>
        <div>
          <label className="block text-[18px] font-semibold" htmlFor="password">
            Contraseña
          </label>
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 min-h-[56px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
            autoComplete="new-password"
            required
            minLength={10}
          />
          <p className="mt-1 text-[16px] text-stone-600">Al menos 10 caracteres.</p>
        </div>
        {error ? (
          <p role="alert" className="text-[18px] font-semibold text-error">
            {error}
          </p>
        ) : null}
        <Boton variante="primario" grande className="w-full" type="submit" disabled={cargando}>
          {cargando ? 'Creando…' : 'Crear cuenta'}
        </Boton>
      </form>
      <p className="text-[17px] text-stone-600">
        ¿Ya tienes cuenta?{' '}
        <Link href="/admin/login" className="font-semibold text-teal underline">
          Entrar
        </Link>
      </p>
    </main>
  )
}
