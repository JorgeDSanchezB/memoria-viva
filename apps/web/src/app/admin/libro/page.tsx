'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { CapituloDTO, LibroDTO, PersonaDTO } from '@memoria-viva/shared'
import { api, ApiError, descargarConToken, tokenAdmin } from '../../../lib/api'
import { useCarga } from '../../../lib/useCarga'
import { elegirPersona } from '../../../lib/persona'
import { NavAdmin } from '../../../components/organisms/NavAdmin'
import { Estado, Tarjeta } from '../../../components/atoms/Tarjeta'
import { Boton } from '../../../components/atoms/Boton'

interface RespuestaLibro {
  libro: LibroDTO
  capitulos: CapituloDTO[]
}

export default function PaginaLibro() {
  const router = useRouter()
  const token = tokenAdmin()
  useEffect(() => {
    if (!token) router.replace('/admin/login')
  }, [token, router])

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
    if (!carga.datos || !token) return
    try {
      const resultado = await descargarConToken(
        `/api/v1/admin/personas/${carga.datos.personaId}/libro/exportacion?formato=${formato}`,
        token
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
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        <h1 className="text-[32px] font-bold">Libro de recuerdos</h1>
        <Estado cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar}>
          {carga.datos ? (
            <>
              {mensaje ? (
                <p role="status" className="rounded-xl bg-tealClaro p-3 text-[18px] text-teal">
                  {mensaje}
                </p>
              ) : null}
              <Tarjeta>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[24px] font-bold">
                      {carga.datos.libro?.titulo ?? 'Aún no hay libro'}
                    </h2>
                    <p className="text-[17px] text-stone-600">
                      {carga.datos.libro
                        ? `Versión ${carga.datos.libro.version} · estado ${carga.datos.libro.estado}`
                        : 'Genera el libro a partir de los recuerdos validados.'}
                    </p>
                  </div>
                  <Boton variante="primario" onClick={() => void generar()} disabled={generando}>
                    {generando ? 'Generando…' : 'Generar libro'}
                  </Boton>
                </div>
              </Tarjeta>

              {carga.datos.libro ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <Boton onClick={() => void exportar('html')}>Exportar HTML</Boton>
                    <Boton onClick={() => void exportar('pdf')}>Exportar PDF</Boton>
                  </div>
                  <Tarjeta>
                    <h2 className="text-[22px] font-bold">Capítulos</h2>
                    {carga.datos.capitulos.length === 0 ? (
                      <p className="mt-2 text-[17px] text-stone-600">
                        No hay capítulos todavía. Añade y valida recuerdos.
                      </p>
                    ) : (
                      <ol className="mt-3 list-decimal space-y-3 pl-6 text-[19px]">
                        {carga.datos.capitulos.map((capitulo) => (
                          <li key={capitulo.id}>
                            <details open={false}>
                              <summary className="cursor-pointer font-semibold">
                                {capitulo.titulo}
                              </summary>
                              {capitulo.texto ? (
                                <div className="mt-2 space-y-3 border-l-4 border-tealClaro pl-4 text-[18px] leading-relaxed">
                                  {capitulo.texto.split(/\n{2,}/).map((parrafo, i) => (
                                    <p key={`${capitulo.id}-p-${i}`}>{parrafo}</p>
                                  ))}
                                </div>
                              ) : (
                                <p className="mt-2 text-[16px] text-stone-600">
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
            </>
          ) : null}
        </Estado>
      </main>
    </>
  )
}
