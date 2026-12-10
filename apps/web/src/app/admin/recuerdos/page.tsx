'use client'

import { useState } from 'react'
import type {
  EsquemaRecuerdosDTO,
  PersonaDTO,
  RecuerdoDTO,
  TipoRecuerdoDTO
} from '@memoria-viva/shared'
import { api } from '../../../lib/api'
import { useSesion } from '../../../lib/sesion'
import { useCarga } from '../../../lib/useCarga'
import { elegirPersona } from '../../../lib/persona'
import { NavAdmin } from '../../../components/organisms/NavAdmin'
import { Estado, EstadoVacio, Tarjeta } from '../../../components/atoms/Tarjeta'
import { Boton } from '../../../components/atoms/Boton'
import { Icono } from '../../../components/atoms/Icono'
import { ListaRecuerdosVirtual } from '../../../components/organisms/ListaRecuerdosVirtual'
import { RecuerdoRenderer } from '../../../components/recuerdos/renderers'

interface ConfigAdmin {
  esquema: EsquemaRecuerdosDTO
  tipos: TipoRecuerdoDTO[]
  etapas: Array<{ id: string; titulo: string }>
  demo: boolean
}

interface PaginaRecuerdos {
  items: RecuerdoDTO[]
  siguienteCursor: string | null
  tieneMas: boolean
}

export default function PaginaRecuerdos() {
  const { soloLectura } = useSesion()
  const [items, setItems] = useState<RecuerdoDTO[]>([])
  const [cursor, setCursor] = useState<string | null>(null)
  const [tieneMas, setTieneMas] = useState(false)
  const [filtroEstado, setFiltroEstado] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('')
  const [seleccionado, setSeleccionado] = useState<RecuerdoDTO | null>(null)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [creando, setCreando] = useState(false)
  const [foto, setFoto] = useState<{ ref: string; url: string } | null>(null)
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const [nuevo, setNuevo] = useState({
    tipo: 'anecdota',
    titulo: '',
    descripcion: '',
    etapa: 'infancia'
  })

  const carga = useCarga(async () => {
    const config = await api<ConfigAdmin>('/api/v1/admin/config')
    const personas = await api<{ items: PersonaDTO[] }>('/api/v1/admin/personas?limit=50')
    const personaId = elegirPersona(personas.items)?.id
    if (!personaId) throw new Error('No hay ninguna persona creada.')
    const pagina = await api<PaginaRecuerdos>(
      `/api/v1/admin/personas/${personaId}/recuerdos?limit=50`
    )
    setItems(pagina.items)
    setCursor(pagina.siguienteCursor)
    setTieneMas(pagina.tieneMas)
    setNuevo((v) => ({ ...v, etapa: config.etapas[0]?.id ?? 'infancia' }))
    return { config, personaId }
  })

  const fetchPagina = async (cursorActual: string | null): Promise<PaginaRecuerdos> => {
    if (!carga.datos) throw new Error('La configuración aún no está cargada.')
    const parametros = new URLSearchParams({ limit: '50' })
    if (cursorActual) parametros.set('cursor', cursorActual)
    if (filtroEstado) parametros.set('estado', filtroEstado)
    if (filtroTipo) parametros.set('tipo', filtroTipo)
    return api<PaginaRecuerdos>(
      `/api/v1/admin/personas/${carga.datos.personaId}/recuerdos?${parametros.toString()}`
    )
  }

  const aplicarFiltros = async (): Promise<void> => {
    setCargandoMas(true)
    try {
      const pagina = await fetchPagina(null)
      setItems(pagina.items)
      setCursor(pagina.siguienteCursor)
      setTieneMas(pagina.tieneMas)
    } catch {
      setMensaje('No se pudo aplicar el filtro.')
    } finally {
      setCargandoMas(false)
    }
  }

  const cargarMas = async (): Promise<void> => {
    if (!cursor || cargandoMas) return
    setCargandoMas(true)
    try {
      const pagina = await fetchPagina(cursor)
      setItems((previos) => [...previos, ...pagina.items])
      setCursor(pagina.siguienteCursor)
      setTieneMas(pagina.tieneMas)
    } catch {
      setMensaje('No se pudo cargar la siguiente página.')
    } finally {
      setCargandoMas(false)
    }
  }

  const validar = async (): Promise<void> => {
    if (!seleccionado) return
    try {
      await api(`/api/v1/admin/recuerdos/${seleccionado.id}/validar`, { metodo: 'POST' })
      setMensaje('Recuerdo validado.')
      setSeleccionado(null)
      await aplicarFiltros()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo validar.')
    }
  }

  const borrar = async (): Promise<void> => {
    if (!seleccionado) return
    if (!window.confirm('¿Borrar este recuerdo? Esta acción no se puede deshacer.')) return
    try {
      await api(`/api/v1/admin/recuerdos/${seleccionado.id}`, { metodo: 'DELETE' })
      setSeleccionado(null)
      await aplicarFiltros()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo borrar.')
    }
  }

  const crear = async (evento: React.FormEvent): Promise<void> => {
    evento.preventDefault()
    if (!carga.datos) return
    setCreando(true)
    try {
      const respuesta = await api<{ recuerdo: RecuerdoDTO; validacion: { ok: boolean } }>(
        `/api/v1/admin/personas/${carga.datos.personaId}/recuerdos`,
        {
          metodo: 'POST',
          cuerpo: {
            tipo: nuevo.tipo,
            atributos: {
              titulo: nuevo.titulo,
              descripcion: nuevo.descripcion,
              etapa: nuevo.etapa,
              ...(foto ? { foto: foto.ref } : {})
            }
          }
        }
      )
      setMensaje(
        respuesta.validacion.ok
          ? 'Recuerdo creado.'
          : 'Recuerdo guardado para revisar: revisa los campos marcados.'
      )
      setNuevo({ tipo: 'anecdota', titulo: '', descripcion: '', etapa: nuevo.etapa })
      setFoto(null)
      await aplicarFiltros()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo crear.')
    } finally {
      setCreando(false)
    }
  }

  const subirFoto = async (evento: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const archivo = evento.target.files?.[0]
    if (!archivo || !carga.datos) return
    setSubiendoFoto(true)
    try {
      const cuerpo = new FormData()
      cuerpo.append('foto', archivo)
      const respuesta = await fetch(
        `/api/v1/admin/personas/${carga.datos.personaId}/fotos`,
        {
          method: 'POST',
          // La sesión va en la cookie HttpOnly; el navegador la añade sola.
          credentials: 'same-origin',
          body: cuerpo
        }
      )
      if (!respuesta.ok) throw new Error('No se pudo subir la foto.')
      const datos = (await respuesta.json()) as { foto: { ref: string; url: string } }
      setFoto(datos.foto)
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo subir la foto.')
    } finally {
      setSubiendoFoto(false)
    }
  }

  return (
    <>
      <NavAdmin />
      <main id="contenido" className="mx-auto max-w-6xl px-4 pb-16 pt-8">
        <header className="entra mb-7 border-b border-linea pb-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Curaduría</p>
              <h1 className="t-titulo mt-1.5">Recuerdos</h1>
            </div>
            <p className="folio pb-1">Archivo · {carga.datos ? items.length : '—'}</p>
          </div>
          <p className="prosa mt-3">
            Revisa lo que se ha contado, corrige lo que haga falta y valida antes de que
            entre en el libro.
          </p>
        </header>
        <Estado cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar}>
          {carga.datos ? (
            <div className="grid gap-6 lg:grid-cols-[minmax(320px,380px)_1fr] lg:items-start">
              <div className="space-y-6">
              {mensaje ? (
                <p
                  role="status"
                  className="rounded-2xl border border-[#C9DED1] bg-tealClaro/70 p-3 text-[17px] text-teal"
                >
                  {mensaje}
                </p>
              ) : null}

              {!soloLectura ? (
              <Tarjeta variante="destacada" titulo="Añadir un recuerdo" kicker="A mano">
                <form onSubmit={crear} className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="etiqueta-campo" htmlFor="tipo">
                      Tipo
                    </label>
                    <select
                      id="tipo"
                      value={nuevo.tipo}
                      onChange={(e) => setNuevo({ ...nuevo, tipo: e.target.value })}
                      className="campo mt-1"
                    >
                      {carga.datos.config.tipos.map((tipo) => (
                        <option key={tipo.id} value={tipo.id}>
                          {tipo.etiqueta}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="etiqueta-campo" htmlFor="etapa">
                      Etapa
                    </label>
                    <select
                      id="etapa"
                      value={nuevo.etapa}
                      onChange={(e) => setNuevo({ ...nuevo, etapa: e.target.value })}
                      className="campo mt-1"
                    >
                      {carga.datos.config.etapas.map((etapa) => (
                        <option key={etapa.id} value={etapa.id}>
                          {etapa.titulo}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="etiqueta-campo" htmlFor="titulo">
                      Título
                    </label>
                    <input
                      id="titulo"
                      value={nuevo.titulo}
                      onChange={(e) => setNuevo({ ...nuevo, titulo: e.target.value })}
                      className="campo mt-1"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="etiqueta-campo" htmlFor="descripcion">
                      Historia
                    </label>
                    <textarea
                      id="descripcion"
                      value={nuevo.descripcion}
                      onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })}
                      className="campo mt-1 min-h-[96px]"
                      required
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <span className="etiqueta-campo" id="etiqueta-foto">
                      Foto (opcional)
                    </span>
                    {/* El selector nativo habla en inglés y no se puede vestir:
                        se esconde y se usa una etiqueta con forma de botón. */}
                    <label
                      htmlFor="foto"
                      className="boton boton--secundario mt-1 min-h-[52px] w-full cursor-pointer border-dashed px-4 text-[17px]"
                    >
                      <Icono nombre="chapa" tamano={20} />
                      <span>{foto ? 'Cambiar la foto' : 'Añadir una foto'}</span>
                      <input
                        id="foto"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={subirFoto}
                        className="sr-only"
                        aria-describedby="etiqueta-foto"
                      />
                    </label>
                    {subiendoFoto ? (
                      <p className="mt-1 text-[15px] text-tintaSuave">Subiendo la foto…</p>
                    ) : null}
                    {foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={foto.url}
                        alt="Vista previa de la foto"
                        className="mt-2 h-32 rounded-xl object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="sm:col-span-2">
                    <Boton
                      variante="primario"
                      type="submit"
                      disabled={creando}
                      className="w-full"
                    >
                      {creando ? 'Guardando…' : 'Guardar recuerdo'}
                    </Boton>
                  </div>
                </form>
              </Tarjeta>
              ) : null}
              </div>

              <div className="space-y-5">
              <div className="flex flex-wrap items-end gap-4 border-y border-linea py-4">
                <div>
                  <label className="etiqueta-campo" htmlFor="filtro-estado">
                    Estado
                  </label>
                  <select
                    id="filtro-estado"
                    value={filtroEstado}
                    onChange={(e) => setFiltroEstado(e.target.value)}
                    className="campo mt-1 max-w-[220px]"
                  >
                    <option value="">Todos</option>
                    <option value="listo">Listo</option>
                    <option value="requiere_revision">Para revisar</option>
                    <option value="borrador">Borrador</option>
                    <option value="excluido">Excluido</option>
                  </select>
                </div>
                <div>
                  <label className="etiqueta-campo" htmlFor="filtro-tipo">
                    Tipo
                  </label>
                  <select
                    id="filtro-tipo"
                    value={filtroTipo}
                    onChange={(e) => setFiltroTipo(e.target.value)}
                    className="campo mt-1 max-w-[220px]"
                  >
                    <option value="">Todos</option>
                    {carga.datos.config.tipos.map((tipo) => (
                      <option key={tipo.id} value={tipo.id}>
                        {tipo.etiqueta}
                      </option>
                    ))}
                  </select>
                </div>
                <Boton onClick={() => void aplicarFiltros()} disabled={cargandoMas}>
                  Filtrar
                </Boton>
              </div>

              {items.length === 0 && !carga.cargando ? (
                <EstadoVacio icono="libro" titulo="No hay recuerdos con estos filtros">
                  Prueba a quitar el filtro de estado o de tipo.
                </EstadoVacio>
              ) : (
                <ListaRecuerdosVirtual
                  items={items}
                  onSeleccionar={setSeleccionado}
                  seleccionadoId={seleccionado?.id}
                />
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[16px] text-tintaSuave">
                  {items.length} recuerdos cargados{tieneMas ? ' · hay más' : ''}
                </p>
                {tieneMas ? (
                  <Boton onClick={() => void cargarMas()} disabled={cargandoMas} icono="flecha">
                    {cargandoMas ? 'Cargando…' : 'Cargar más'}
                  </Boton>
                ) : null}
              </div>
              </div>

              {seleccionado ? (
                <>
                  <div
                    className="fixed inset-0 z-20 bg-tinta/35 backdrop-blur-[2px]"
                    onClick={() => setSeleccionado(null)}
                    aria-hidden="true"
                  />
                  <aside
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="detalle-recuerdo"
                    onKeyDown={(evento) => {
                      if (evento.key === 'Escape') setSeleccionado(null)
                    }}
                    className="fixed inset-y-0 right-0 z-30 w-full max-w-lg overflow-y-auto border-l border-linea bg-papelAlto p-5 shadow-alzado"
                  >
                    <div className="mb-4 flex items-center justify-between gap-2">
                      <div>
                        <p className="eyebrow">Recuerdo</p>
                        <h2 id="detalle-recuerdo" className="titulo-display text-[28px]">
                          Detalle
                        </h2>
                      </div>
                      <button
                        type="button"
                        autoFocus
                        onClick={() => setSeleccionado(null)}
                        className="boton boton--secundario min-h-[48px] px-4 text-[17px]"
                      >
                        Cerrar
                      </button>
                    </div>
                    <RecuerdoRenderer
                      recuerdo={seleccionado}
                      esquema={carga.datos.config.esquema}
                      tipos={carga.datos.config.tipos}
                    />
                    {!soloLectura ? (
                      <div className="mt-6 flex flex-wrap gap-3 border-t border-linea pt-4">
                        <Boton
                          variante="primario"
                          icono="escudo"
                          onClick={() => void validar()}
                          disabled={seleccionado.estado === 'listo'}
                        >
                          Validar
                        </Boton>
                        <Boton variante="peligro" icono="papelera" onClick={() => void borrar()}>
                          Borrar
                        </Boton>
                      </div>
                    ) : null}
                  </aside>
                </>
              ) : null}
            </div>
          ) : null}
        </Estado>
      </main>
    </>
  )
}
