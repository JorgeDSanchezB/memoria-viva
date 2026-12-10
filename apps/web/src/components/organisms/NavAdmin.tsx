'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api } from '../../lib/api'
import { SelectorPersona } from './SelectorPersona'

const enlaces = [
  { href: '/admin', etiqueta: 'Inicio' },
  { href: '/admin/recuerdos', etiqueta: 'Recuerdos' },
  { href: '/admin/libro', etiqueta: 'Libro' },
  { href: '/admin/ajustes', etiqueta: 'Ajustes' },
  { href: '/admin/cuenta', etiqueta: 'Cuenta' }
]

export function NavAdmin() {
  const router = useRouter()
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/admin" className="text-[20px] font-bold text-teal">
          Memoria Viva
        </Link>
        <SelectorPersona />
        <nav aria-label="Panel de familia" className="flex flex-wrap gap-2">
          {enlaces.map((enlace) => (
            <Link
              key={enlace.href}
              href={enlace.href}
              className="rounded-xl px-3 py-2 text-[17px] font-semibold text-tinta hover:bg-tealClaro"
            >
              {enlace.etiqueta}
            </Link>
          ))}
          <button
            type="button"
            className="min-h-[48px] rounded-xl px-3 text-[17px] font-semibold text-error hover:bg-red-50"
            onClick={() => {
              // El servidor borra la cookie: no queda sesión en el navegador.
              void api('/api/v1/auth/logout', { metodo: 'POST' })
                .catch(() => undefined)
                .finally(() => router.push('/admin/login'))
            }}
          >
            Salir
          </button>
        </nav>
      </div>
    </header>
  )
}
