'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { ConsentimientoDTO, PersonaDTO } from '@memoria-viva/shared'
import { api, ApiError, descargarConToken, tokenAdmin } from '../../../lib/api'
import { useCarga } from '../../../lib/useCarga'
import { elegirPersona } from '../../../lib/persona'
import { NavAdmin } from '../../../components/organisms/NavAdmin'
import { Estado, Tarjeta } from '../../../components/atoms/Tarjeta'
import { Boton } from '../../../components/atoms/Boton'

interface DatosAjustes {
  persona: PersonaDTO
  consentimientos: ConsentimientoDTO[]
  dispositivos: Array<{
    id: string
    nombre: string
    ultimoUsoEn: string | null
    revocadoEn: string | null
    createdAt: string
  }>
}

export default function PaginaAjustes() {
  const router = useRouter()
  const token = tokenAdmin()
  useEffect(() => {
    if (!token) router.replace('/admin/login')
  }, [token, router])

  const [mensaje, setMensaje] = useState<string | null>(null)
  const [enlace, setEnlace] = useState<string | null>(null)
  const [confirmacion, setConfirmacion] = useState('')
  const [nombreNueva, setNombreNueva] = useState('')
  const [fechaNueva, setFechaNueva] = useState('')

  const crearPersona = async (evento: React.FormEvent): Promise<void> => {
    evento.preventDefault()
    try {
      await api('/api/v1/admin/personas', {
        metodo: 'POST',
        cuerpo: {
          nombre: nombreNueva,
          ...(fechaNueva ? { fechaNacimiento: `${fechaNueva}T00:00:00.000Z` } : {})
        }
      })
      setNombreNueva('')
      setFechaNueva('')
      setMensaje('Persona creada. Ya puedes elegirla arriba y otorgarle consentimiento.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo crear la persona.')
    }
  }

  const carga = useCarga(async () => {
    const personas = await api<{ items: PersonaDTO[] }>('/api/v1/admin/personas?limit=50')
    const persona = elegirPersona(personas.items)
    if (!persona) throw new Error('No hay ninguna persona creada.')
    const [consentimientos, dispositivos] = await Promise.all([
      api<{ items: ConsentimientoDTO[] }>(
        `/api/v1/admin/personas/${persona.id}/consentimientos?limit=20`
      ),
      api<{ items: DatosAjustes['dispositivos'] }>(
        `/api/v1/admin/personas/${persona.id}/dispositivos?limit=20`
      )
    ])
    return {
      persona,
      consentimientos: consentimientos.items,
      dispositivos: dispositivos.items
    }
  })

  const otorgar = async (): Promise<void> => {
    if (!carga.datos) return
    try {
      await api(`/api/v1/admin/personas/${carga.datos.persona.id}/consentimientos`, {
        metodo: 'POST',
        cuerpo: {
          alcance: {
            conversacionIA: true,
            audioAlmacenado: true,
            exportacionFamiliar: true
          }
        }
      })
      setMensaje('Consentimiento otorgado.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo otorgar.')
    }
  }

  const revocar = async (id: string): Promise<void> => {
    try {
      await api(`/api/v1/admin/consentimientos/${id}/revocar`, {
        metodo: 'POST',
        cuerpo: { motivo: 'Revocado desde el panel de familia' }
      })
      setMensaje('Consentimiento revocado. La IA queda bloqueada.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo revocar.')
    }
  }

  const crearEnlace = async (): Promise<void> => {
    if (!carga.datos) return
    try {
      const respuesta = await api<{ token: string }>(
        `/api/v1/admin/personas/${carga.datos.persona.id}/dispositivos`,
        { metodo: 'POST', cuerpo: { nombre: 'Móvil de la usuaria' } }
      )
      setEnlace(`${window.location.origin}/ella?t=${respuesta.token}`)
      setMensaje('Enlace creado. Se muestra una sola vez; guárdalo.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo crear el enlace.')
    }
  }

  const revocarEnlace = async (id: string): Promise<void> => {
    try {
      await api(`/api/v1/admin/dispositivos/${id}`, { metodo: 'DELETE' })
      setMensaje('Enlace revocado.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo revocar.')
    }
  }

  const exportar = async (): Promise<void> => {
    if (!carga.datos || !token) return
    try {
      const resultado = await descargarConToken(
        `/api/v1/admin/personas/${carga.datos.persona.id}/exportacion`,
        token
      )
      const url = URL.createObjectURL(resultado.blob)
      const enlaceDescarga = document.createElement('a')
      enlaceDescarga.href = url
      enlaceDescarga.download = `memoria-viva-${carga.datos.persona.nombre
        .toLowerCase()
        .replace(/\s+/g, '-')}.json`
      enlaceDescarga.click()
      URL.revokeObjectURL(url)
      setMensaje('Exportación descargada.')
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo exportar.')
    }
  }

  const borrarTodo = async (): Promise<void> => {
    if (!carga.datos) return
    try {
      await api(`/api/v1/admin/personas/${carga.datos.persona.id}`, {
        metodo: 'DELETE',
        cuerpo: { confirmacion }
      })
      setMensaje('Persona y datos borrados por completo.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo borrar.')
    }
  }

  const activo = carga.datos?.consentimientos.find((c) => c.estado === 'activo')

  return (
    <>
      <NavAdmin />
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
        <h1 className="text-[32px] font-bold">Ajustes y privacidad</h1>
        <Estado cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar}>
          {carga.datos ? (
            <>
              {mensaje ? (
                <p role="status" className="rounded-xl bg-tealClaro p-3 text-[18px] text-teal">
                  {mensaje}
                </p>
              ) : null}

              <Tarjeta>
                <h2 className="text-[24px] font-bold">Añadir otra persona</h2>
                <p className="mt-1 text-[17px] text-stone-600">
                  Cada persona tiene su propia conversación, sus recuerdos y su libro. Cambia
                  entre ellas con el selector de arriba.
                </p>
                <form onSubmit={crearPersona} className="mt-3 space-y-3">
                  <div>
                    <label className="block text-[17px] font-semibold" htmlFor="nombre-nueva">
                      Nombre
                    </label>
                    <input
                      id="nombre-nueva"
                      value={nombreNueva}
                      onChange={(e) => setNombreNueva(e.target.value)}
                      className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
                      required
                      minLength={2}
                    />
                  </div>
                  <div>
                    <label className="block text-[17px] font-semibold" htmlFor="fecha-nueva">
                      Fecha de nacimiento (opcional)
                    </label>
                    <input
                      id="fecha-nueva"
                      type="date"
                      value={fechaNueva}
                      onChange={(e) => setFechaNueva(e.target.value)}
                      className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
                    />
                  </div>
                  <Boton type="submit">Crear persona</Boton>
                </form>
              </Tarjeta>

              <Tarjeta>
                <h2 className="text-[24px] font-bold">{carga.datos.persona.nombre}</h2>
                <p className="mt-1 text-[17px] text-stone-600">
                  Consentimiento {activo ? 'activo' : 'no activo'}. La persona puede revocarlo en
                  cualquier momento.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Boton variante="primario" onClick={() => void otorgar()}>
                    Otorgar consentimiento
                  </Boton>
                  {activo ? (
                    <Boton variante="peligro" onClick={() => void revocar(activo.id)}>
                      Revocar
                    </Boton>
                  ) : null}
                </div>
                {carga.datos.consentimientos.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {carga.datos.consentimientos.map((c) => (
                      <li key={c.id} className="rounded-xl bg-stone-50 p-3">
                        <p className="text-[17px]">
                          Versión {c.version} · {c.estado === 'activo' ? 'activo' : 'revocado'} ·{' '}
                          {new Date(c.otorgadoEn).toLocaleDateString('es-ES')}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Tarjeta>

              <Tarjeta>
                <h2 className="text-[24px] font-bold">Enlace del dispositivo</h2>
                <p className="mt-1 text-[17px] text-stone-600">
                  Ábrelo en el móvil de tu familiar. No hace falta instalar nada.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Boton onClick={() => void crearEnlace()}>Crear enlace</Boton>
                </div>
                {enlace ? (
                  <p className="mt-3 break-all rounded-xl bg-amber-50 p-3 text-[18px] text-amber-900">
                    {enlace}
                  </p>
                ) : null}
                {carga.datos.dispositivos.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {carga.datos.dispositivos.map((d) => (
                      <li
                        key={d.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 p-3"
                      >
                        <span className="text-[17px]">
                          {d.nombre} · {d.revocadoEn ? 'revocado' : 'activo'}
                        </span>
                        {!d.revocadoEn ? (
                          <button
                            type="button"
                            onClick={() => void revocarEnlace(d.id)}
                            className="min-h-[48px] rounded-xl border-2 border-stone-300 px-3 text-[16px] font-semibold"
                          >
                            Revocar
                          </button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Tarjeta>

              <Tarjeta>
                <h2 className="text-[24px] font-bold">Exportar y borrar</h2>
                <p className="mt-1 text-[17px] text-stone-600">
                  Puedes llevarte todos los datos o borrarlos por completo. El borrado es
                  irreversible.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Boton onClick={() => void exportar()}>Exportar todo (JSON)</Boton>
                </div>
                <div className="mt-4">
                  <label className="block text-[17px] font-semibold" htmlFor="confirmacion">
                    Para borrar, escribe BORRAR seguido del nombre exacto
                  </label>
                  <input
                    id="confirmacion"
                    value={confirmacion}
                    onChange={(e) => setConfirmacion(e.target.value)}
                    className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
                    placeholder={`BORRAR ${carga.datos.persona.nombre}`}
                  />
                  <Boton
                    variante="peligro"
                    className="mt-2"
                    onClick={() => void borrarTodo()}
                    disabled={confirmacion !== `BORRAR ${carga.datos.persona.nombre}`}
                  >
                    Borrar todos los datos
                  </Boton>
                </div>
              </Tarjeta>
            </>
          ) : null}
        </Estado>
      </main>
    </>
  )
}
