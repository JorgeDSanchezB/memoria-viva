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
  /** Correo de quien está mirando: su propia cuenta no se puede quitar. */
  email: string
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

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre'
]

/** Índice de la página: se ancla a cada sección y solo lista lo que se ve. */
const INDICE = [
  { id: 's-personas', numero: '01', nombre: 'Personas', soloEdicion: true },
  { id: 's-consentimiento', numero: '02', nombre: 'Consentimiento', soloEdicion: true },
  { id: 's-enlace', numero: '03', nombre: 'Enlace del móvil', soloEdicion: true },
  { id: 's-acceso', numero: '04', nombre: 'Quién entra', soloEdicion: true },
  { id: 's-datos', numero: '05', nombre: 'Tus datos', soloEdicion: true },
  { id: 's-actividad', numero: '06', nombre: 'Actividad', soloEdicion: false }
]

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
  const anioActual = new Date().getFullYear()
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [enlace, setEnlace] = useState<string | null>(null)
  const [confirmacion, setConfirmacion] = useState('')
  const [nombreNueva, setNombreNueva] = useState('')
  const [generoNueva, setGeneroNueva] = useState<'' | 'femenino' | 'masculino'>('')
  const [diaNueva, setDiaNueva] = useState('')
  const [mesNueva, setMesNueva] = useState('')
  const [anioNueva, setAnioNueva] = useState('')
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
          ...(generoNueva ? { genero: generoNueva } : {}),
          ...(diaNueva && mesNueva && anioNueva
            ? {
                fechaNacimiento: `${anioNueva}-${mesNueva.padStart(2, '0')}-${diaNueva.padStart(
                  2,
                  '0'
                )}T12:00:00.000Z`
              }
            : {})
        }
      })
      setNombreNueva('')
      setGeneroNueva('')
      setDiaNueva('')
      setMesNueva('')
      setAnioNueva('')
      setMensaje('Persona creada. Ya puedes elegirla arriba y otorgarle consentimiento.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo crear la persona.')
    }
  }

  /**
   * El género solo sirve para concordar las preguntas («eras niña» / «eras
   * niño»). Se guarda al momento porque el error se nota en la siguiente
   * pregunta, no al cabo de un rato.
   */
  const cambiarGenero = async (valor: '' | 'femenino' | 'masculino'): Promise<void> => {
    if (!carga.datos) return
    try {
      await api(`/api/v1/admin/personas/${carga.datos.persona.id}`, {
        metodo: 'PATCH',
        cuerpo: { genero: valor === '' ? null : valor }
      })
      setMensaje('Guardado. Las próximas preguntas usarán esa concordancia.')
      carga.recargar()
    } catch (motivo) {
      setMensaje(motivo instanceof Error ? motivo.message : 'No se pudo guardar.')
    }
  }

  const carga = useCarga(async () => {
    const sesion = await api<{
      familiar: { familiarId: string; email: string; rol: DatosAjustes['rol'] }
    }>('/api/v1/auth/sesion')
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
      email: sesion.familiar.email,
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
  const emailPropio = carga.datos?.email ?? ''

  return (
    <>
      <NavAdmin />
      <main id="contenido" className="mx-auto max-w-6xl px-4 pb-16 pt-8">
        <header className="entra mb-8 border-b border-linea pb-5">
          <p className="eyebrow">Privacidad y cuidado</p>
          <h1 className="t-titulo mt-1.5">Ajustes y privacidad</h1>
          <p className="prosa mt-2">
            Aquí decides quién entra, qué se guarda y qué se borra. Nada se comparte con
            terceros sin que lo autorices.
          </p>
        </header>
        {/* Misma orilla que el resto del panel. La columna se estrecha para que
            la línea de lectura no pase de ~72 caracteres, y el hueco de la
            derecha se aprovecha como índice: la página es larga. */}
        <div className="grid gap-x-14 lg:grid-cols-[minmax(0,720px)_190px]">
        <div className="min-w-0">
        <Estado cargando={carga.cargando} error={carga.error} onReintentar={carga.recargar}>
          {carga.datos ? (
            <>
              {mensaje ? (
                <p role="status" className="rounded-xl bg-tealClaro p-3 text-[18px] text-teal">
                  {mensaje}
                </p>
              ) : null}

              {soloLectura ? (
                <p className="rounded-xl bg-papelHondo p-3 text-[17px] text-tinta">
                  Tu cuenta es de solo lectura: puedes consultar la historia, el libro y los
                  ajustes, pero no cambiar nada ni exportar datos.
                </p>
              ) : null}

              {!soloLectura ? (
                <Tarjeta variante="regla" className="mb-10" id="s-personas" kicker="01 · Personas">
                  <h2 className="t-seccion">Añadir otra persona</h2>
                <p className="mt-1 text-[17px] text-tintaSuave">
                  Cada persona tiene su propia conversación, sus recuerdos y su libro. Cambia
                  entre ellas con el selector de arriba.
                </p>
                <div className="mt-5 rounded-xl border border-linea px-4 py-4">
                  <label className="etiqueta-campo" htmlFor="genero-actual">
                    Cómo se refiere a {carga.datos.persona.nombre}
                  </label>
                  <p className="mt-1 text-[15px] leading-relaxed text-tintaSuave">
                    Solo cambia la concordancia de las preguntas. Si no lo indicas, se habla en
                    neutro.
                  </p>
                  <select
                    id="genero-actual"
                    value={carga.datos.persona.genero ?? ''}
                    onChange={(e) =>
                      void cambiarGenero(e.target.value as '' | 'femenino' | 'masculino')
                    }
                    className="campo mt-2 max-w-[280px]"
                  >
                    <option value="">No consta (neutro)</option>
                    <option value="femenino">Femenino — «eras niña»</option>
                    <option value="masculino">Masculino — «eras niño»</option>
                  </select>
                </div>

                <form onSubmit={crearPersona} className="mt-6 space-y-3">
                  <div>
                    <label className="block text-[17px] font-semibold" htmlFor="nombre-nueva">
                      Nombre
                    </label>
                    <input
                      id="nombre-nueva"
                      value={nombreNueva}
                      onChange={(e) => setNombreNueva(e.target.value)}
                      className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-linea px-3 text-[18px]"
                      required
                      minLength={2}
                    />
                  </div>
                  <div>
                    <label className="block text-[17px] font-semibold" htmlFor="genero-nueva">
                      Género (opcional)
                    </label>
                    <select
                      id="genero-nueva"
                      value={generoNueva}
                      onChange={(e) =>
                        setGeneroNueva(e.target.value as '' | 'femenino' | 'masculino')
                      }
                      className="campo mt-1"
                    >
                      <option value="">No consta (neutro)</option>
                      <option value="femenino">Femenino</option>
                      <option value="masculino">Masculino</option>
                    </select>
                  </div>
                  <fieldset>
                    <legend className="etiqueta-campo">Fecha de nacimiento (opcional)</legend>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[15px] text-tintaSuave">
                        Día
                        <select
                          value={diaNueva}
                          onChange={(e) => setDiaNueva(e.target.value)}
                          className="campo mt-1"
                        >
                          <option value="">—</option>
                          {Array.from({ length: 31 }, (_, i) => String(i + 1)).map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[15px] text-tintaSuave">
                        Mes
                        <select
                          value={mesNueva}
                          onChange={(e) => setMesNueva(e.target.value)}
                          className="campo mt-1"
                        >
                          <option value="">—</option>
                          {MESES.map((nombre, i) => (
                            <option key={nombre} value={String(i + 1)}>
                              {nombre}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[15px] text-tintaSuave">
                        Año
                        <select
                          value={anioNueva}
                          onChange={(e) => setAnioNueva(e.target.value)}
                          className="campo mt-1"
                        >
                          <option value="">—</option>
                          {Array.from({ length: 110 }, (_, i) => String(anioActual - i)).map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </fieldset>
                  <Boton type="submit">Crear persona</Boton>
                </form>
              </Tarjeta>
              ) : null}

              <Tarjeta variante="regla" className="mb-10" id="s-consentimiento" kicker="02 · Consentimiento">
                <h2 className="t-seccion">{carga.datos.persona.nombre}</h2>
                <p className="mt-1 text-[17px] text-tintaSuave">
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
                      <li key={c.id} className="rounded-xl bg-papelHondo p-3">
                        <p className="text-[17px]">
                          Versión {c.version} · {c.estado === 'activo' ? 'activo' : 'revocado'} ·{' '}
                          {new Date(c.otorgadoEn).toLocaleDateString('es-ES')}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Tarjeta>

              <Tarjeta variante="regla" className="mb-10" id="s-enlace" kicker="03 · Enlace del móvil">
                <h2 className="t-seccion">Enlace del dispositivo</h2>
                <p className="mt-1 text-[17px] text-tintaSuave">
                  Ábrelo en el móvil de tu familiar. No hace falta instalar nada.
                </p>
                {!soloLectura ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Boton onClick={() => void crearEnlace()}>Crear enlace</Boton>
                  </div>
                ) : null}
                {enlace ? (
                  <p className="mt-3 break-all rounded-xl bg-[#FBF3E2] p-3 text-[18px] text-ambar">
                    {enlace}
                  </p>
                ) : null}
                {carga.datos.dispositivos.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {carga.datos.dispositivos.map((d) => (
                      <li key={d.id} className="rounded-xl bg-papelHondo p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[17px]">
                            {d.nombre} · {d.revocadoEn ? 'revocado' : 'activo'}
                          </span>
                          {!d.revocadoEn && !soloLectura ? (
                            <button
                              type="button"
                              onClick={() => void revocarEnlace(d.id)}
                              className="min-h-[48px] rounded-xl border-2 border-linea px-3 text-[16px] font-semibold"
                            >
                              Revocar
                            </button>
                          ) : null}
                        </div>
                        <p className="mt-1 text-[16px] text-tintaSuave">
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

              <Tarjeta variante="regla" className="mb-10" id="s-acceso" kicker="04 · Quién entra">
                <h2 className="t-seccion">Personas con acceso</h2>
                <p className="mt-1 text-[17px] text-tintaSuave">
                  Quién puede entrar al panel. «Solo lectura» sirve para un familiar que quiere
                  ver la historia sin poder cambiarla.
                </p>
                <ul className="mt-4 space-y-2">
                  {carga.datos.familiares.map((f) => (
                    <li key={f.id} className="rounded-xl bg-papelHondo p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[17px]">
                          {f.nombre} · {f.email} · {ETIQUETA_ROL[f.rol] ?? f.rol}
                        </span>
                        {!soloLectura && f.email !== emailPropio ? (
                          <button
                            type="button"
                            onClick={() => void quitarFamiliar(f.id)}
                            className="boton boton--secundario min-h-[48px] px-3 text-[16px]"
                          >
                            Quitar acceso
                          </button>
                        ) : f.email === emailPropio ? (
                          <span className="text-[15px] font-bold uppercase tracking-[0.12em] text-tintaSuave">
                            Tu cuenta
                          </span>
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
                        className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-linea px-3 text-[18px]"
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
                        className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-linea px-3 text-[18px]"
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
                        className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-linea px-3 text-[18px]"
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
                  <p className="mt-3 break-all rounded-xl bg-[#FBF3E2] p-3 text-[18px] text-ambar">
                    Contraseña temporal: {passwordTemporal} — se muestra una sola vez. Que la
                    cambie al entrar, en «Cuenta».
                  </p>
                ) : null}
              </Tarjeta>

              {!soloLectura ? (
                <Tarjeta id="s-datos" kicker="05 · Tus datos" className="papel--peligro mb-10">
                  <h2 className="text-[24px] font-bold text-error">Exportar y borrar</h2>
                <p className="mt-1 text-[17px] text-tintaSuave">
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
                    className="mt-1 min-h-[52px] w-full rounded-xl border-2 border-linea px-3 text-[18px]"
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
                <Tarjeta variante="regla" className="mb-10" id="s-actividad" kicker="06 · Actividad">
                  <h2 className="t-seccion">Actividad reciente del panel</h2>
                <p className="mt-1 text-[17px] text-tintaSuave">
                  Quién exportó, borró o cambió qué, y cuándo. Se guarda aunque después se borre a
                  la persona.
                </p>
                {carga.datos.actividad.length > 0 ? (
                  <ul className="mt-4 space-y-2">
                    {carga.datos.actividad.map((registro) => (
                      <li key={registro.id} className="rounded-xl bg-papelHondo p-3">
                        <p className="text-[17px] font-semibold">
                          {ETIQUETAS_ACTIVIDAD[registro.accion] ?? registro.accion}
                        </p>
                        <p className="mt-1 text-[16px] text-tintaSuave">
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
                  <p className="mt-3 text-[17px] text-tintaSuave">
                    Todavía no hay acciones registradas.
                  </p>
                )}
                </Tarjeta>
              ) : null}
            </>
          ) : null}
        </Estado>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <p className="eyebrow">Índice</p>
            <ol className="mt-3 border-t border-linea">
              {INDICE.filter((entrada) => !entrada.soloEdicion || !soloLectura).map((entrada) => (
                <li key={entrada.id}>
                  <a
                    href={`#${entrada.id}`}
                    className="flex items-baseline gap-2.5 border-b border-linea/70 py-2.5 text-[14px] leading-snug text-tintaSuave transition-colors hover:text-teal"
                  >
                    <span className="numero-display shrink-0 text-[12px] text-terracota/80">
                      {entrada.numero}
                    </span>
                    {entrada.nombre}
                  </a>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[13px] leading-relaxed text-tintaTenue">
              Todo lo que cambies aquí queda registrado en la actividad del panel.
            </p>
          </div>
        </aside>
        </div>
      </main>
    </>
  )
}
