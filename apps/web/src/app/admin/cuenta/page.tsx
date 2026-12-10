'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { api, ApiError } from '../../../lib/api'
import { Boton } from '../../../components/atoms/Boton'
import { Etiqueta, Tarjeta } from '../../../components/atoms/Tarjeta'
import { Icono } from '../../../components/atoms/Icono'
import { NavAdmin } from '../../../components/organisms/NavAdmin'

const ETIQUETA_ROL: Record<string, string> = {
  admin: 'Administra',
  editor: 'Edita',
  lector: 'Solo lectura'
}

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
      <main id="contenido" className="mx-auto max-w-2xl px-4 pb-16 pt-8">
        <header className="entra mb-7 border-b border-linea pb-5">
          <p className="eyebrow">Tu acceso</p>
          <h1 className="t-titulo mt-1.5">Tu cuenta</h1>
          <p className="prosa mt-2">
            Aquí ves con qué cuenta has entrado y puedes cambiar la contraseña cuando quieras.
          </p>
        </header>

        {familiar ? (
          <Tarjeta variante="destacada" className="mb-6">
            <dl className="grid gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-[15px] font-bold uppercase tracking-[0.12em] text-tintaSuave">
                  Nombre
                </dt>
                <dd className="mt-1 text-[18px] font-bold text-tinta">{familiar.nombre}</dd>
              </div>
              <div>
                <dt className="text-[15px] font-bold uppercase tracking-[0.12em] text-tintaSuave">
                  Correo
                </dt>
                <dd className="mt-1 break-all text-[18px] text-tinta">{familiar.email}</dd>
              </div>
              <div>
                <dt className="text-[15px] font-bold uppercase tracking-[0.12em] text-tintaSuave">
                  Permiso
                </dt>
                <dd className="mt-1">
                  <Etiqueta tono={familiar.rol === 'lector' ? 'neutral' : 'exito'} punto>
                    {ETIQUETA_ROL[familiar.rol] ?? familiar.rol}
                  </Etiqueta>
                </dd>
              </div>
            </dl>
          </Tarjeta>
        ) : null}

        <Tarjeta titulo="Cambiar contraseña" kicker="Seguridad">
          <form onSubmit={cambiar} className="space-y-4">
            <div>
              <label className="etiqueta-campo" htmlFor="actual">
                Contraseña actual
              </label>
              <input
                id="actual"
                type="password"
                value={actual}
                onChange={(e) => setActual(e.target.value)}
                className="campo"
                autoComplete="current-password"
                required
              />
            </div>
            <div>
              <label className="etiqueta-campo" htmlFor="nueva">
                Contraseña nueva
              </label>
              <input
                id="nueva"
                type="password"
                value={nueva}
                onChange={(e) => setNueva(e.target.value)}
                className="campo"
                autoComplete="new-password"
                minLength={10}
                aria-describedby="ayuda-nueva"
                required
              />
              <p id="ayuda-nueva" className="ayuda-campo">
                Al menos 10 caracteres. Si hay más de una persona con acceso, cada una tiene su
                propia cuenta.
              </p>
            </div>
            <div>
              <label className="etiqueta-campo" htmlFor="repetida">
                Repite la contraseña nueva
              </label>
              <input
                id="repetida"
                type="password"
                value={repetida}
                onChange={(e) => setRepetida(e.target.value)}
                className="campo"
                autoComplete="new-password"
                minLength={10}
                required
              />
            </div>
            {error ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[#E7C4C0] bg-[#F9EAE8] p-3 text-[17px] font-bold text-error"
              >
                <Icono nombre="nube" tamano={20} className="mt-0.5 shrink-0" />
                {error}
              </p>
            ) : null}
            {mensaje ? (
              <p
                role="status"
                className="rounded-xl border border-[#C9DED1] bg-tealClaro/70 p-3 text-[17px] font-bold text-teal"
              >
                {mensaje}
              </p>
            ) : null}
            <Boton variante="primario" grande className="w-full" type="submit" disabled={cargando}>
              {cargando ? 'Guardando…' : 'Guardar contraseña'}
            </Boton>
          </form>
        </Tarjeta>
      </main>
    </>
  )
}
