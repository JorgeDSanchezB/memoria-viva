'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { api } from '../../lib/api'
import { useSesion } from '../../lib/sesion'
import { Icono } from '../atoms/Icono'
import { SelectorPersona } from './SelectorPersona'

const enlaces = [
  { href: '/admin', etiqueta: 'Inicio' },
  { href: '/admin/recuerdos', etiqueta: 'Recuerdos' },
  { href: '/admin/libro', etiqueta: 'Libro' },
  { href: '/admin/ajustes', etiqueta: 'Ajustes' },
  { href: '/admin/cuenta', etiqueta: 'Cuenta' }
]

/** Marca: un libro abierto y el nombre, con el subtítulo en versalitas. */
function Marca() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-teal/25 bg-teal text-papelAlto shadow-papel">
        <Icono nombre="libro" tamano={18} />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[20px] font-semibold leading-none tracking-tight text-tinta">
          Memoria Viva
        </span>
        <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.18em] text-tintaTenue">
          Panel de familia
        </span>
      </span>
    </span>
  )
}

export function NavAdmin() {
  const ruta = usePathname()
  const { familiar, soloLectura } = useSesion()

  return (
    <header className="franja no-imprimir sticky top-0 z-30 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-2.5">
        <Link href="/admin" className="shrink-0 rounded-lg">
          <Marca />
        </Link>

        <nav
          aria-label="Panel de familia"
          className="order-3 -mx-1 flex w-full items-center gap-0.5 overflow-x-auto sm:order-2 sm:mx-0 sm:w-auto"
        >
          {enlaces.map((enlace) => {
            const activo =
              enlace.href === '/admin' ? ruta === '/admin' : ruta.startsWith(enlace.href)
            return (
              <Link
                key={enlace.href}
                href={enlace.href}
                aria-current={activo ? 'page' : undefined}
                className={`group relative shrink-0 rounded-md px-2.5 py-2 text-[15px] font-bold transition-colors ${
                  activo ? 'text-teal' : 'text-tintaSuave hover:text-tinta'
                }`}
              >
                {enlace.etiqueta}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-2.5 bottom-0.5 h-[2px] origin-left rounded-full bg-terracota transition-transform duration-200 ${
                    activo ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-50'
                  }`}
                />
              </Link>
            )
          })}
        </nav>

        <div className="order-2 flex flex-wrap items-center gap-2 sm:order-3">
          <SelectorPersona />
          {soloLectura ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-lineaFuerte bg-papelHondo px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.08em] text-tintaSuave"
              title={`Sesión de ${familiar?.email ?? 'un familiar'} con permiso de solo lectura`}
            >
              <Icono nombre="ojo" tamano={14} />
              Solo lectura
            </span>
          ) : null}
          <button
            type="button"
            className="boton boton--fantasma min-h-[40px] px-2.5 text-[15px]"
            onClick={() => {
              // El servidor borra la cookie. Se navega de cero para que la
              // interfaz no recuerde el rol de la sesión anterior.
              void api('/api/v1/auth/logout', { metodo: 'POST' })
                .catch(() => undefined)
                .finally(() => window.location.assign('/admin/login'))
            }}
          >
            Salir
          </button>
        </div>
      </div>
    </header>
  )
}
