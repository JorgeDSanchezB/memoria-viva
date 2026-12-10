import type { ReactNode } from 'react'
import Link from 'next/link'
import { Icono } from '../atoms/Icono'

/**
 * Marco editorial de las pantallas de acceso y alta: una portada a la
 * izquierda, con la frase que justifica el producto, y el formulario sobre
 * papel a la derecha. En móvil se queda solo el formulario, con la marca
 * arriba: nadie debería tener que hacer scroll para entrar.
 */
export function MarcoAcceso({
  children,
  titulo,
  entrada,
  antetitulo = 'Acceso'
}: {
  children: ReactNode
  titulo: string
  entrada: string
  antetitulo?: string
}) {
  return (
    <main id="contenido" className="grid min-h-dvh lg:grid-cols-[1.02fr_1fr]">
      <section className="relative hidden overflow-hidden bg-teal px-12 py-11 text-papelAlto lg:flex lg:flex-col lg:justify-between">
        {/* Luz de sala: un degradado sin bordes duros. Los arcos concéntricos
            de antes cruzaban el titular y ensuciaban la lectura. */}
        <span
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(115%_75%_at_12%_-5%,rgba(255,253,248,0.11),rgba(255,253,248,0)_62%)]"
          aria-hidden="true"
        />
        {/* El canto del libro: un filete de oro en el borde interior. */}
        <span
          className="pointer-events-none absolute inset-y-0 right-0 w-px bg-gradient-to-b from-dorado/0 via-dorado/35 to-dorado/0"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute inset-y-0 right-8 flex items-center"
          aria-hidden="true"
        >
          <span className="lomo text-papelAlto/30">Archivo familiar · 2026</span>
        </span>

        <Link href="/ella" className="relative flex items-center gap-3 text-papelAlto">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-papelAlto text-teal">
            <Icono nombre="libro" tamano={22} />
          </span>
          <span className="font-display text-[24px] font-semibold tracking-tight">Memoria Viva</span>
        </Link>

        <div className="relative max-w-[30ch]">
          <p className="eyebrow eyebrow--claro">Archivo familiar</p>
          <p className="mt-5 text-pretty font-display text-[clamp(30px,1.45rem+1.15vw,40px)] font-medium leading-[1.06] tracking-[-0.03em] text-papelAlto">
            Hay historias que solo se pierden <em className="italic text-doradoClaro">cuando nadie</em>{' '}
            las pregunta.
          </p>
          <span className="mt-8 block h-[1px] w-24 bg-papelAlto/25" aria-hidden="true" />
          <p className="mt-6 max-w-[32ch] text-[17px] leading-relaxed text-papelAlto/75">
            Un libro escrito con la voz de quien lo vivió, capítulo a capítulo y sin prisa.
          </p>
        </div>

        <ul className="relative max-w-[34ch] border-t border-papelAlto/15">
          <li className="flex items-center gap-3 border-b border-papelAlto/10 py-3 text-[15px] text-papelAlto/80">
            <Icono nombre="micro" tamano={18} /> Conversación guiada, con voz o texto
          </li>
          <li className="flex items-center gap-3 border-b border-papelAlto/10 py-3 text-[15px] text-papelAlto/80">
            <Icono nombre="escudo" tamano={18} /> Consentimiento explícito y revocable
          </li>
          <li className="flex items-center gap-3 py-3 text-[15px] text-papelAlto/80">
            <Icono nombre="personas" tamano={18} /> La familia decide quién entra
          </li>
        </ul>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-9 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-teal/25 bg-teal text-papelAlto">
              <Icono nombre="libro" tamano={20} />
            </span>
            <span className="font-display text-[22px] font-semibold text-tinta">Memoria Viva</span>
          </div>
          <p className="eyebrow">{antetitulo}</p>
          <h1 className="t-titulo mt-2">{titulo}</h1>
          <p className="prosa mt-3">{entrada}</p>
          <div className="mt-8">{children}</div>
        </div>
      </section>
    </main>
  )
}
