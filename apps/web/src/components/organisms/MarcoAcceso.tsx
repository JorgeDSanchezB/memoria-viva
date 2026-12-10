import type { ReactNode } from 'react'
import Link from 'next/link'
import { Icono } from '../atoms/Icono'

/**
 * Marco editorial de las pantallas de acceso y alta: una portada de libro a la
 * izquierda y el formulario sobre papel a la derecha. En móvil se queda solo el
 * formulario, con la marca arriba.
 */
export function MarcoAcceso({
  children,
  titulo,
  entrada
}: {
  children: ReactNode
  titulo: string
  entrada: string
}) {
  return (
    <main id="contenido" className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-teal px-12 py-14 text-papelAlto lg:flex lg:flex-col lg:justify-between">
        <span
          className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full border border-papelAlto/10"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute -bottom-32 -left-20 h-[360px] w-[360px] rounded-full border border-papelAlto/10"
          aria-hidden="true"
        />

        <Link href="/ella" className="relative flex items-center gap-3 text-papelAlto">
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-papelAlto/30">
            <Icono nombre="libro" tamano={22} />
          </span>
          <span className="font-display text-[24px] font-semibold tracking-tight">Memoria Viva</span>
        </Link>

        <div className="relative max-w-[26ch]">
          <p className="eyebrow eyebrow--claro">Archivo familiar</p>
          <p className="mt-4 font-display text-[44px] leading-[1.05] text-papelAlto">
            Hay historias que solo se pierden <em className="italic text-[#D9C48A]">cuando nadie</em>{' '}
            las pregunta.
          </p>
          <span className="mt-8 block h-[1px] w-24 bg-papelAlto/30" aria-hidden="true" />
          <p className="mt-6 max-w-[30ch] text-[17px] leading-relaxed text-papelAlto/75">
            Un libro escrito con la voz de quien lo vivió, capítulo a capítulo y sin prisa.
          </p>
        </div>

        <ul className="relative space-y-2 text-[16px] text-papelAlto/75">
          <li className="flex items-center gap-2.5">
            <Icono nombre="micro" tamano={18} /> Conversación guiada, con voz o texto
          </li>
          <li className="flex items-center gap-2.5">
            <Icono nombre="escudo" tamano={18} /> Consentimiento explícito y revocable
          </li>
          <li className="flex items-center gap-2.5">
            <Icono nombre="personas" tamano={18} /> La familia decide quién entra
          </li>
        </ul>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-teal text-papelAlto">
              <Icono nombre="libro" tamano={20} />
            </span>
            <span className="font-display text-[22px] font-semibold text-tinta">Memoria Viva</span>
          </div>
          <h1 className="titulo-display text-[40px] sm:text-[46px]">{titulo}</h1>
          <p className="prosa mt-3">{entrada}</p>
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </main>
  )
}