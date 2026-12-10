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

/** Marca: un libro abierto con una semilla en el lomo. */
function Marca() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-teal text-papelAlto">
        <Icono nombre="libro" tamano={19} />
      </span>
      <span className="leading-none">
        <span className="block font-display text-[20px] font-semibold tracking-tight text-tinta">
          Memoria Viva
        </span>
        <span className="eyebrow mt-1 block text-[11px] text-tintaSuave">Panel de familia</span>
      </span>
    </span>
  )
}

export function NavAdmin() {
  const ruta = usePathname()
  const { familiar, soloLectura } = useSesion()

  return (
    <header className="franja no-imprimir sticky top-0 z-30 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-3">
        <Link href="/admin" className="shrink-0">
          <Marca />
        </Link>

        <nav aria-label="Panel de familia" className="order-3 flex w-full items-center gap-1 sm:order-2 sm:w-auto">
          {enlaces.map((enlace) => {
            const activo =
              enlace.href === '/admin'
                ? ruta === '/admin'
                : ruta.startsWith(enlace.href)
            return (
              <Link
                key={enlace.href}
                href={enlace.href}
                aria-current={activo ? 'page' : undefined}
                className={`relative rounded-lg px-3 py-2 text-[16px] font-bold transition-colors ${
                  activo
                    ? 'text-teal'
                    : 'text-tintaSuave hover:bg-papelAlto/70 hover:text-tinta'
                }`}
              >
                {enlace.etiqueta}
                <span
                  className={`absolute inset-x-3 -bottom-[3px] h-[2px] rounded-full bg-terracota transition-opacity ${
                    activo ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </Link>
            )
          })}
        </nav>

        <div className="order-2 flex flex-wrap items-center gap-3 sm:order-3">
          <SelectorPersona />
          {soloLectura ? (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-linea bg-papelHondo px-3 py-1 text-[14px] font-bold text-tintaSuave"
              title={`Sesión de ${familiar?.email ?? 'un familiar'} con permiso de solo lectura`}
            >
              <Icono nombre="ojo" tamano={16} />
              Solo lectura
            </span>
          ) : null}
          <button
            type="button"
            className="boton boton--fantasma min-h-[44px] px-3 text-[16px]"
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