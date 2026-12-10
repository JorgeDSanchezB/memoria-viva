'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { CapituloDTO, LibroDTO, PersonaDTO } from '@memoria-viva/shared'
import { api, ApiError, descargar } from '../../../lib/api'
import { useCarga } from '../../../lib/useCarga'
import { elegirPersona } from '../../../lib/persona'
import { NavAdmin } from '../../../components/organisms/NavAdmin'
import { Estado, Tarjeta } from '../../../components/atoms/Tarjeta'
import { useSesion } from '../../../lib/sesion'
import { Boton } from '../../../components/atoms/Boton'

interface RespuestaLibro {
  libro: LibroDTO
  capitulos: CapituloDTO[]
}

export default function PaginaLibro() {
  const { soloLectura } = useSesion()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [generando, setGenerando] = useState(false)

  const carga = useCarga(async () => {
    const personas = await api<{ items: PersonaDTO[] }>('/api/v1/admin/personas?limit=50')
    const personaId = elegirPersona(personas.items)?.id
    if (!personaId) throw new Error('No hay ninguna persona creada.')
    try {
      const libro = await api<RespuestaLibro>(`/api/v1/admin/personas/${personaId}/libro`)
      return { personaId, ...libro }
    } catch (motivo) {
      if (motivo instanceof ApiError && motivo.status === 404) {
        return { personaId, libro: null, capitulos: [] }
      }
      throw motivo
    }
  })

  const generar = async (): Promise<void> => {
    if (!carga.datos) return
    setGenerando(true)
    setMensaje('Generando el libro…')
    try {
      await api(`/api/v1/admin/personas/${carga.datos.personaId}/libro/generar`, {
        metodo: 'POST'
      })
      for (let i = 0; i < 20; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 800))
        try {
          const actual = await api<RespuestaLibro>(
            `/api/v1/admin/personas/${carga.datos.personaId}/libro`
          )
          if (actual.libro.estado === 'listo') {
            setMensaje('Libro generado. Ya puedes exportarlo.')
            carga.recargar()
            setGenerando(false)
            return
          }
        } catch {
          // Todavía no existe; se reintenta.
        }
      }
      setMensaje('La generación sigue en curso. Recarga la página en unos segundos.')
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo generar el libro.')
    } finally {
      setGenerando(false)
    }
  }

  const exportar = async (formato: 'html' | 'pdf'): Promise<void> => {
    if (!carga.datos) return
    try {
      const resultado = await descargar(
        `/api/v1/admin/personas/${carga.datos.personaId}/libro/exportacion?formato=${formato}`
      )
      const url = URL.createObjectURL(resultado.blob)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = resultado.nombre
      enlace.click()
      URL.revokeObjectURL(url)
      setMensaje(`Descargado: ${resultado.nombre}`)
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo exportar.')
    }
  }

  return (
    <>
      <NavAdmin />
      <main id="contenido" className="mx-auto max-w-6xl px-4 pb-16 pt-8">
        <header className="entra mb-8 border-b border-linea pb-5">
          <p className="eyebrow">Capítulos de una vida</p>
          <h1 className="t-titulo mt-1.5">Libro de recuerdos</h1>
          <p className="prosa mt-2">
            El libro se arma con los recuerdos validados. Puedes descargarlo en HTML para leerlo o
            en PDF para imprimirlo y regalarlo.
          </p>
        </header>
        <div className="grid gap-x-14 gap-y-9 lg:grid-cols-[minmax(0,1fr)_264px]">
          <div className="min-w-0">
        <Estado cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar}>
          {carga.datos ? (
            <div className="space-y-6">
              {mensaje ? (
                <p
                  role="status"
                  className="rounded-2xl border border-[#C9DED1] bg-tealClaro/70 p-3 text-[17px] text-teal"
                >
                  {mensaje}
                </p>
              ) : null}

              <Tarjeta variante="destacada" className="relative overflow-hidden">
                <p className="eyebrow">Portada</p>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-6">
                  <div>
                    <h2 className="titulo-display max-w-[22ch] text-[34px] leading-[1.1] sm:text-[40px]">
                      {carga.datos.libro?.titulo ?? 'Aún no hay libro'}
                    </h2>
                    <p className="mt-3 text-[16px] text-tintaSuave">
                      {carga.datos.libro
                        ? `Versión ${carga.datos.libro.version} · ${
                            carga.datos.libro.estado === 'listo'
                              ? 'listo para leer'
                              : `estado ${carga.datos.libro.estado}`
                          }`
                        : 'Se escribe a partir de los recuerdos validados.'}
                    </p>
                  </div>
                  {!soloLectura ? (
                    <Boton
                      variante="primario"
                      icono="libro"
                      onClick={() => void generar()}
                      disabled={generando}
                    >
                      {generando ? 'Generando…' : 'Generar libro'}
                    </Boton>
                  ) : null}
                </div>
              </Tarjeta>

              {!carga.datos.libro ? (
                <p className="text-[16px] leading-relaxed text-tintaSuave">
                  Se genera con los recuerdos marcados como listos. Si queda alguno por revisar,{' '}
                  <Link
                    href="/admin/recuerdos"
                    className="whitespace-nowrap font-bold text-teal underline decoration-terracota/40 decoration-2 underline-offset-4"
                  >
                    valídalo en Recuerdos
                  </Link>
                  .
                </p>
              ) : null}

              {carga.datos.libro ? (
                <>
                  {!soloLectura ? (
                    <div className="flex flex-wrap gap-3">
                      <Boton icono="descargar" onClick={() => void exportar('html')}>
                        Exportar HTML
                      </Boton>
                      <Boton icono="descargar" onClick={() => void exportar('pdf')}>
                        Exportar PDF
                      </Boton>
                    </div>
                  ) : null}
                  <Tarjeta>
                    <div className="flex items-baseline justify-between gap-3 border-b border-linea pb-3">
                      <h2 className="t-seccion">Capítulos</h2>
                      <p className="folio">{carga.datos.capitulos.length} en total</p>
                    </div>
                    {carga.datos.capitulos.length === 0 ? (
                      <p className="mt-3 text-[17px] text-tintaSuave">
                        No hay capítulos todavía. Añade y valida recuerdos.
                      </p>
                    ) : (
                      <ol className="mt-4 divide-y divide-linea">
                        {carga.datos.capitulos.map((capitulo, indice) => (
                          <li key={capitulo.id} className="py-2">
                            <details open={false} className="group">
                              <summary className="flex cursor-pointer items-center gap-4 rounded-xl px-1 py-2 hover:bg-papelHondo">
                                <span className="numero-display w-10 shrink-0 text-[22px] text-terracota/80">
                                  {String(indice + 1).padStart(2, '0')}
                                </span>
                                <span className="flex-1 text-[20px] font-bold text-tinta">
                                  {capitulo.titulo}
                                </span>
                                <span className="text-[14px] font-bold uppercase tracking-[0.12em] text-tintaSuave group-open:hidden">
                                  Abrir
                                </span>
                                <span className="hidden text-[14px] font-bold uppercase tracking-[0.12em] text-tintaSuave group-open:inline">
                                  Cerrar
                                </span>
                              </summary>
                              {capitulo.texto ? (
                                <div className="mt-3 space-y-3 border-l-2 border-terracota/30 pl-4 text-[18px] leading-relaxed text-tinta">
                                  {capitulo.texto.split(/\n{2,}/).map((parrafo, i) => (
                                    <p key={`${capitulo.id}-p-${i}`}>{parrafo}</p>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-3 pl-14 text-[16px] text-tintaSuave">
                                  Este capítulo aún no tiene texto narrado: se exportará con los
                                  recuerdos tal como los contó la persona.
                                </p>
                              )}
                            </details>
                          </li>
                        ))}
                      </ol>
                    )}
                  </Tarjeta>
                </>
              ) : null}
            </div>
          ) : null}
        </Estado>
          </div>

          {/* Columna de margen: el pie de página del libro, como en un impreso. */}
          <aside className="lg:border-l lg:border-linea lg:pl-8">
            <p className="eyebrow">Cómo se arma</p>
            <ol className="mt-4 divide-y divide-linea border-y border-linea">
              {[
                [
                  '01',
                  'Recuerdos validados',
                  'Lo que ella contó y la familia revisó. Nada entra sin pasar por ahí.'
                ],
                [
                  '02',
                  'Capítulos por etapa',
                  'Cada etapa de su vida se escribe en primera persona, con sus palabras.'
                ],
                [
                  '03',
                  'Un libro para regalar',
                  'HTML para leer en el móvil, PDF para imprimir y encuadernar.'
                ]
              ].map(([numero, titulo, detalle]) => (
                <li key={numero} className="flex gap-3 py-4">
                  <span className="numero-display shrink-0 pt-0.5 text-[15px] text-terracota/80">
                    {numero}
                  </span>
                  <span>
                    <span className="block text-[16px] font-bold leading-snug text-tinta">
                      {titulo}
                    </span>
                    <span className="mt-1 block text-[14px] leading-relaxed text-tintaSuave">
                      {detalle}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-5 text-[14px] leading-relaxed text-tintaTenue">
              El PDF respeta la maqueta del libro: portada, capítulos y colofón con la fecha de
              entrega.
            </p>
          </aside>
        </div>
      </main>
    </>
  )
}
