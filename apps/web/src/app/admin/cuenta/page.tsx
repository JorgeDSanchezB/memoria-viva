'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, ApiError, tokenAdmin } from '../../../lib/api'
import { Boton } from '../../../components/atoms/Boton'
import { NavAdmin } from '../../../components/organisms/NavAdmin'

interface Sesion {
  familiarId: string
  nombre: string
  email: string
  rol: string
}

export default function PaginaCuenta() {
  const router = useRouter()
  const [familiar, setFamiliar] = useState<Sesion | null>(null)
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [repetida, setRepetida] = useState('')
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)

  useEffect(() => {
    if (!tokenAdmin()) {
      router.replace('/admin/login')
      return
    }
    void api<{ familiar: Sesion }>('/api/v1/auth/sesion')
      .then((r) => setFamiliar(r.familiar))
      .catch(() => router.replace('/admin/login'))
  }, [router])

  const cambiar = async (evento: React.FormEvent): Promise<void> => {
    evento.preventDefault()
    setError(null)
    setMensaje(null)
    if (nueva !== repetida) {
      setError('Las dos contraseñas nuevas no coinciden.')
      return
    }
    setCargando(true)
    try {
      await api('/api/v1/auth/password', {
        metodo: 'POST',
        cuerpo: { passwordActual: actual, passwordNueva: nueva }
      })
      setMensaje('Contraseña actualizada.')
      setActual('')
      setNueva('')
      setRepetida('')
    } catch (motivo) {
      setError(
        motivo instanceof ApiError ? motivo.message : 'No se pudo cambiar la contraseña.'
      )
    } finally {
      setCargando(false)
    }
  }

  return (
    <>
      <NavAdmin />
      <main className="mx-auto max-w-md space-y-6 px-4 py-6">
        <h1 className="text-[32px] font-bold">Tu cuenta</h1>
        {familiar ? (
          <p className="text-[18px] text-stone-700">
            {familiar.nombre} · {familiar.email} · {familiar.rol}
          </p>
        ) : null}
        <form onSubmit={cambiar} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="text-[24px] font-bold">Cambiar contraseña</h2>
          <div>
            <label className="block text-[18px] font-semibold" htmlFor="actual">
              Contraseña actual
            </label>
            <input
              id="actual"
              type="password"
              value={actual}
              onChange={(e) => setActual(e.target.value)}
              className="mt-1 min-h-[56px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
              autoComplete="current-password"
              required
            />
          </div>
          <div>
            <label className="block text-[18px] font-semibold" htmlFor="nueva">
              Contraseña nueva
            </label>
            <input
              id="nueva"
              type="password"
              value={nueva}
              onChange={(e) => setNueva(e.target.value)}
              className="mt-1 min-h-[56px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
              autoComplete="new-password"
              minLength={10}
              required
            />
          </div>
          <div>
            <label className="block text-[18px] font-semibold" htmlFor="repetida">
              Repite la contraseña nueva
            </label>
            <input
              id="repetida"
              type="password"
              value={repetida}
              onChange={(e) => setRepetida(e.target.value)}
              className="mt-1 min-h-[56px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
              autoComplete="new-password"
              minLength={10}
              required
            />
          </div>
          {error ? (
            <p role="alert" className="text-[18px] font-semibold text-error">
              {error}
            </p>
          ) : null}
          {mensaje ? (
            <p role="status" className="text-[18px] font-semibold text-teal">
              {mensaje}
            </p>
          ) : null}
          <Boton variante="primario" grande className="w-full" type="submit" disabled={cargando}>
            {cargando ? 'Guardando…' : 'Guardar contraseña'}
          </Boton>
        </form>
      </main>
    </>
  )
}
