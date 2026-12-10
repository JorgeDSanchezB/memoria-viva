'use client'

import { useState } from 'react'
import type { ConsentimientoDTO, PersonaDTO } from '@memoria-viva/shared'
import { api, ApiError, descargar } from '../../../lib/api'
import { useCarga } from '../../../lib/useCarga'
import { elegirPersona } from '../../../lib/persona'
import { NavAdmin } from '../../../components/organisms/NavAdmin'
import { Estado, Tarjeta } from '../../../components/atoms/Tarjeta'
import { Boton } from '../../../components/atoms/Boton'

interface RegistroActividad {
  id: string
  familiarEmail: string | null
  accion: string
  personaId: string | null
  detalle: Record<string, unknown> | null
  createdAt: string
}

interface FamiliarPanel {
  id: string
  nombre: string
  email: string
  rol: 'admin' | 'editor' | 'lector'
  createdAt: string
}

interface DatosAjustes {
  rol: 'admin' | 'editor' | 'lector'
  persona: PersonaDTO
  consentimientos: ConsentimientoDTO[]
  dispositivos: Array<{
    id: string
    nombre: string
    ultimoUsoEn: string | null
    revocadoEn: string | null
    expiresAt: string | null
    createdAt: string
  }>
  familiares: FamiliarPanel[]
  actividad: RegistroActividad[]
  nombres: Record<string, string>
}

/** Texto legible para cada acción auditada; la clave es estable en la API. */
const ETIQUETAS_ACTIVIDAD: Record<string, string> = {
  'persona.crear': 'Creó una persona',
  'persona.actualizar': 'Cambió los datos de una persona',
  'persona.borrar': 'Borró una persona y todos sus datos',
  'consentimiento.otorgar': 'Otorgó el consentimiento',
  'consentimiento.revocar': 'Revocó el consentimiento',
  'dispositivo.crear': 'Creó un enlace de dispositivo',
  'dispositivo.revocar': 'Revocó un enlace de dispositivo',
  'recuerdo.crear': 'Añadió un recuerdo',
  'recuerdo.actualizar': 'Editó un recuerdo',
  'recuerdo.validar': 'Validó un recuerdo',
  'recuerdo.borrar': 'Borró un recuerdo',
  'libro.generar': 'Pidió generar el libro',
  'libro.exportar': 'Exportó el libro',
  'datos.exportar': 'Exportó todos los datos',
  'password.cambiar': 'Cambió la contraseña del panel',
  'alerta.resolver': 'Resolvió una alerta',
  'familiar.crear': 'Dio acceso a otro familiar',
  'familiar.borrar': 'Quitó el acceso a un familiar'
}

const ETIQUETA_ROL: Record<string, string> = {
  admin: 'Administra',
  editor: 'Edita',
  lector: 'Solo lectura'
}

function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function fechaCorta(iso: string): string {
  return new Date(iso).toLocaleDateString('es-ES')
}

export default function PaginaAjustes() {
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [enlace, setEnlace] = useState<string | null>(null)
  const [confirmacion, setConfirmacion] = useState('')
  const [nombreNueva, setNombreNueva] = useState('')
  const [fechaNueva, setFechaNueva] = useState('')
  const [nuevoFamiliar, setNuevoFamiliar] = useState({
    nombre: '',
    email: '',
    rol: 'lector' as FamiliarPanel['rol']
  })
  const [passwordTemporal, setPasswordTemporal] = useState<string | null>(null)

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
    const sesion = await api<{ familiar: { familiarId: string; rol: DatosAjustes['rol'] } }>(
      '/api/v1/auth/sesion'
    )
    const personas = await api<{ items: PersonaDTO[] }>('/api/v1/admin/personas?limit=50')
    const persona = elegirPersona(personas.items)
    if (!persona) throw new Error('No hay ninguna persona creada.')
    const [consentimientos, dispositivos, familiares, actividad] = await Promise.all([
      api<{ items: ConsentimientoDTO[] }>(
        `/api/v1/admin/personas/${persona.id}/consentimientos?limit=20`
      ),
      api<{ items: DatosAjustes['dispositivos'] }>(
        `/api/v1/admin/personas/${persona.id}/dispositivos?limit=20`
      ),
      api<{ items: FamiliarPanel[] }>('/api/v1/admin/familiares?limit=50'),
      // El registro de auditoría no está al alcance de un lector.
      sesion.familiar.rol === 'lector'
        ? Promise.resolve({ items: [] as RegistroActividad[] })
        : api<{ items: RegistroActividad[] }>('/api/v1/admin/auditoria?limit=15')
    ])
    return {
      rol: sesion.familiar.rol,
      persona,
      consentimientos: consentimientos.items,
      dispositivos: dispositivos.items,
      familiares: familiares.items,
      actividad: actividad.items,
      nombres: Object.fromEntries(personas.items.map((p) => [p.id, p.nombre]))
    }
  })

  const crearFamiliar = async (evento: React.FormEvent): Promise<void> => {
    evento.preventDefault()
    try {
      const respuesta = await api<{ familiar: FamiliarPanel; passwordTemporal: string }>(
        '/api/v1/admin/familiares',
        { metodo: 'POST', cuerpo: nuevoFamiliar }
      )
      setPasswordTemporal(respuesta.passwordTemporal)
      setMensaje(`Acceso creado para ${respuesta.familiar.email}.`)
      setNuevoFamiliar({ nombre: '', email: '', rol: 'lector' })
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo crear el acceso.')
    }
  }

  const quitarFamiliar = async (id: string): Promise<void> => {
    try {
      await api(`/api/v1/admin/familiares/${id}`, { metodo: 'DELETE' })
      setMensaje('Acceso retirado.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo retirar el acceso.')
    }
  }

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
      const respuesta = await api<{ token: string; expiresAt: string | null }>(
        `/api/v1/admin/personas/${carga.datos.persona.id}/dispositivos`,
        { metodo: 'POST', cuerpo: { nombre: 'Móvil de la usuaria' } }
      )
      setEnlace(`${window.location.origin}/ella?t=${respuesta.token}`)
      setMensaje(
        respuesta.expiresAt
          ? `Enlace creado. Caduca el ${fechaCorta(respuesta.expiresAt)}. Se muestra una sola vez; guárdalo.`
          : 'Enlace creado sin caducidad. Se muestra una sola vez; guárdalo.'
      )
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
    if (!carga.datos) return
    try {
      const resultado = await descargar(
        `/api/v1/admin/personas/${carga.datos.persona.id}/exportacion`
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
      carga.recargar()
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
  const soloLectura = carga.datos?.rol === 'lector'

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

              {soloLectura ? (
                <p className="rounded-xl bg-stone-100 p-3 text-[17px] text-stone-700">
                  Tu cuenta es de solo lectura: puedes consultar la historia, el libro y los
                  ajustes, pero no cambiar nada ni exportar datos.
                </p>
              ) : null}

              {!soloLectura ? (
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
              ) : null}

              <Tarjeta>
                <h2 className="text-[24px] font-bold">{carga.datos.persona.nombre}</h2>
                <p className="mt-1 text-[17px] text-stone-600">
                  Consentimiento {activo ? 'activo' : 'no activo'}. La persona puede revocarlo en
                  cualquier momento.
                </p>
                {!soloLectura ? (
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
                ) : null}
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
                {!soloLectura ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Boton onClick={() => void crearEnlace()}>Crear enlace</Boton>
                  </div>
                ) : null}
                {enlace ? (
                  <p className="mt-3 break-all rounded-xl bg-amber-50 p-3 text-[18px] text-amber-900">
                    {enlace}
                  </p>
                ) : null}
                {carga.datos.dispositivos.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {carga.datos.dispositivos.map((d) => (
                      <li key={d.id} className="rounded-xl bg-stone-50 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[17px]">
                            {d.nombre} · {d.revocadoEn ? 'revocado' : 'activo'}
                          </span>
                          {!d.revocadoEn && !soloLectura ? (
                            <button
                              type="button"
                              onClick={() => void revocarEnlace(d.id)}
                              className="min-h-[48px] rounded-xl border-2 border-stone-300 px-3 text-[16px] font-semibold"
                            >
                              Revocar
                            </button>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[16px] text-stone-600">
                          {!d.expiresAt
                            ? 'Sin caducidad: vale hasta que se revoque'
                            : new Date(d.expiresAt) < new Date()
                              ? `Caducó el ${fechaCorta(d.expiresAt)}`
                              : `Caduca el ${fechaCorta(d.expiresAt)}`}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Tarjeta>

              <Tarjeta>
                <h2 className="text-[24px] font-bold">Personas con acceso</h2>
                <p className="mt-1 text-[17px] text-stone-600">
                  Quién puede entrar al panel. «Solo lectura» sirve para un familiar que quiere
                  ver la historia sin poder cambiarla.
                </p>
                <ul className="mt-4 space-y-2">
                  {carga.datos.familiares.map((f) => (
                    <li key={f.id} className="rounded-xl bg-stone-50 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[17px]">
                          {f.nombre} · {f.email} · {ETIQUETA_ROL[f.rol] ?? f.rol}
                        </span>
                        {!soloLectura ? (
                          <button
                            type="button"
                            onClick={() => void quitarFamiliar(f.id)}
                            className="min-h-[48px] rounded-xl border-2 border-stone-300 px-3 text-[16px] font-semibold"
                          >
                            Quitar acceso
                          </button>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
                {!soloLectura ? (
                  <form onSubmit={crearFamiliar} className="mt-4 space-y-3">
                    <div>
                      <label className="block text-[17px] font-semibold" htmlFor="familiar-nombre">
                        Nombre
                      </label>
                      <input
                        id="familiar-nombre"
                        value={nuevoFamiliar.nombre}
                        onChange={(e) =>
                          setNuevoFamiliar({ ...nuevoFamiliar, nombre: e.target.value })
                        }
                        className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
                        required
                        minLength={2}
                      />
                    </div>
                    <div>
                      <label className="block text-[17px] font-semibold" htmlFor="familiar-email">
                        Correo electrónico
                      </label>
                      <input
                        id="familiar-email"
                        type="email"
                        value={nuevoFamiliar.email}
                        onChange={(e) =>
                          setNuevoFamiliar({ ...nuevoFamiliar, email: e.target.value })
                        }
                        className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[17px] font-semibold" htmlFor="familiar-rol">
                        Permiso
                      </label>
                      <select
                        id="familiar-rol"
                        value={nuevoFamiliar.rol}
                        onChange={(e) =>
                          setNuevoFamiliar({
                            ...nuevoFamiliar,
                            rol: e.target.value as FamiliarPanel['rol']
                          })
                        }
                        className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-stone-300 px-3 text-[18px]"
                      >
                        <option value="lector">Solo lectura</option>
                        <option value="editor">Puede editar</option>
                        <option value="admin">Administra</option>
                      </select>
                    </div>
                    <Boton type="submit">Dar acceso</Boton>
                  </form>
                ) : null}
                {passwordTemporal ? (
                  <p className="mt-3 break-all rounded-xl bg-amber-50 p-3 text-[18px] text-amber-900">
                    Contraseña temporal: {passwordTemporal} — se muestra una sola vez. Que la
                    cambie al entrar, en «Cuenta».
                  </p>
                ) : null}
              </Tarjeta>

              {!soloLectura ? (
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
              ) : null}

              {!soloLectura ? (
                <Tarjeta>
                  <h2 className="text-[24px] font-bold">Actividad reciente del panel</h2>
                <p className="mt-1 text-[17px] text-stone-600">
                  Quién exportó, borró o cambió qué, y cuándo. Se guarda aunque después se borre a
                  la persona.
                </p>
                {carga.datos.actividad.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {carga.datos.actividad.map((registro) => (
                      <li key={registro.id} className="rounded-xl bg-stone-50 p-3">
                        <p className="text-[17px] font-semibold">
                          {ETIQUETAS_ACTIVIDAD[registro.accion] ?? registro.accion}
                        </p>
                        <p className="mt-1 text-[16px] text-stone-600">
                          {registro.personaId
                            ? `Persona: ${carga.datos?.nombres[registro.personaId] ?? 'ya borrada'} · `
                            : ''}
                          {registro.familiarEmail ?? 'cuenta desconocida'} ·{' '}
                          {fechaHora(registro.createdAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-[17px] text-stone-600">
                    Todavía no hay acciones registradas.
                  </p>
                )}
                </Tarjeta>
              ) : null}
            </>
          ) : null}
        </Estado>
      </main>
    </>
  )
}
