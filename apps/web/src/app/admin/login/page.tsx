'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, ApiError } from '../../../lib/api'
import { Boton } from '../../../components/atoms/Boton'

export default function PaginaLogin() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)

  const entrar = async (evento: React.FormEvent): Promise<void> => {
    evento.preventDefault()
    setCargando(true)
    setError(null)
    try {
      // La respuesta deja la sesión en una cookie HttpOnly: aquí no se guarda
      // ningún token.
      await api('/api/v1/auth/login', {
        metodo: 'POST',
        cuerpo: { email, password }
      })
      router.push('/admin')
    } catch (motivo) {
      setError(
        motivo instanceof ApiError
          ? motivo.message
          : 'No se pudo entrar. Inténtalo de nuevo.'
      )
    } finally {
      setCargando(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-8">
      <h1 className="text-[32px] font-bold text-teal">Panel de familia</h1>
      <p className="text-[18px] text-stone-600">
        Entra para acompañar, revisar y exportar la historia de tu familiar.
      </p>
      <form onSubmit={entrar} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
        <div>
          <label className="block text-[18px] font-semibold" htmlFor="email">
            Correo electrónico
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 min-h-[56px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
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
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 min-h-[56px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
            required
          />
        </div>
        {error ? (
          <p role="alert" className="text-[18px] font-semibold text-error">
            {error}
          </p>
        ) : null}
        <Boton variante="primario" grande className="w-full" type="submit" disabled={cargando}>
          {cargando ? 'Entrando…' : 'Entrar'}
        </Boton>
      </form>
      <p className="rounded-xl bg-tealClaro p-3 text-[16px] text-teal">
        En modo demo puedes entrar con familia@memoriaviva.local y la contraseña familiar-demo-2026.
      </p>
      <p className="text-[17px] text-stone-600">
        ¿Primera vez?{' '}
        <Link href="/admin/registro" className="font-semibold text-teal underline">
          Crear la cuenta de la familia
        </Link>
      </p>
    </main>
  )
}
