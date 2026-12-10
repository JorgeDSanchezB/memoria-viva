'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api, ApiError } from '../../../lib/api'
import { Boton } from '../../../components/atoms/Boton'
import { Icono } from '../../../components/atoms/Icono'
import { MarcoAcceso } from '../../../components/organisms/MarcoAcceso'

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
    <>
      <MarcoAcceso
      titulo="Panel de familia"
      entrada="Entra para acompañar, revisar y exportar la historia de tu familiar."
    >
      <form onSubmit={entrar} className="hoja hoja--alzada p-6">
        <div>
          <label className="etiqueta-campo" htmlFor="email">
            Correo electrónico
          </label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="campo"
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
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="campo"
            required
          />
        </div>
        {error ? (
          <p
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-[#E7C4C0] border-l-[3px] border-l-error bg-[#F9EAE8] p-3 text-[16px] font-bold leading-snug text-error"
          >
            <Icono nombre="nube" tamano={20} className="mt-0.5 shrink-0" />
            {error}
          </p>
        ) : null}
        <Boton
          variante="primario"
          grande
          type="submit"
          disabled={cargando}
          className="mt-5 w-full"
        >
          {cargando ? 'Entrando…' : 'Entrar'}
        </Boton>
      </form>

      <p className="mt-5 border-l-2 border-dorado/60 pl-3 text-[15px] leading-relaxed text-tintaSuave">
        <span className="font-bold text-tinta">Modo demo.</span> Entra con{' '}
        <strong className="font-bold text-tinta">familia@memoriaviva.local</strong> y la contraseña{' '}
        <strong className="font-bold text-tinta">familiar-demo-2026</strong>.
      </p>

      <p className="mt-7 border-t border-linea pt-5 text-[16px] text-tintaSuave">
        ¿Primera vez?{' '}
        <Link href="/admin/registro" className="enlace-flecha text-[16px] underline decoration-terracota/40 decoration-2 underline-offset-4 hover:decoration-terracota">
          Crear la cuenta de la familia
          <Icono nombre="flecha" tamano={16} />
        </Link>
      </p>
    </MarcoAcceso>
    </>
  )
}