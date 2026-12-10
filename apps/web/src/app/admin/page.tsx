'use client'

import Link from 'next/link'
import type { AlertaBienestarDTO, PersonaDTO, SesionDTO, TurnoDTO } from '@memoria-viva/shared'
import { api } from '../../lib/api'
import { useCarga } from '../../lib/useCarga'
import { elegirPersona } from '../../lib/persona'
import { formatearDia, formatearNumero } from '../../lib/formato'
import { NavAdmin } from '../../components/organisms/NavAdmin'
import { Tarjeta, Etiqueta, Estado, EstadoVacio } from '../../components/atoms/Tarjeta'
import { Icono, type NombreIcono } from '../../components/atoms/Icono'

interface Resumen {
  recuerdos: number
  sesiones: number
  alertasPendientes: number
  consentimientoActivo: boolean
  dispositivoActivo: boolean
}

const ACCESOS: Array<{
  href: string
  titulo: string
  detalle: string
  icono: NombreIcono
}> = [
  {
    href: '/admin/recuerdos',
    titulo: 'Revisar recuerdos',
    detalle: 'Curar lo que se ha contado y validar lo dudoso.',
    icono: 'libro'
  },
  {
    href: '/admin/libro',
    titulo: 'Generar y exportar el libro',
    detalle: 'Armar los capítulos y descargarlos en HTML o PDF.',
    icono: 'descargar'
  },
  {
    href: '/admin/ajustes',
    titulo: 'Consentimiento y enlaces',
    detalle: 'Otorgar o revocar consentimiento, crear el enlace del móvil.',
    icono: 'escudo'
  }
]

function Cifra({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div>
      <dt className="text-[15px] font-bold uppercase tracking-[0.12em] text-tintaSuave">{etiqueta}</dt>
      <dd className="numero-display mt-1 text-[26px] text-tinta">{valor}</dd>
    </div>
  )
}

/** Círculo con las iniciales: retrato sin foto, que es lo que hay. */
function Iniciales({ nombre }: { nombre: string }) {
  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? '')
    .join('')
  return (
    <span
      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#C9DED1] bg-tealClaro font-display text-[24px] font-semibold text-teal"
      aria-hidden="true"
    >
      {iniciales}
    </span>
  )
}

export default function PaginaAdmin() {
  // Sin sesión, la primera llamada devuelve 401 y `api` redirige al acceso.
  const carga = useCarga(async () => {
    const personas = await api<{ items: PersonaDTO[] }>('/api/v1/admin/personas?limit=10')
    if (personas.items.length === 0) {
      return { persona: null, resumen: null, alertas: [], personas: [], turnos: [] }
    }
    const persona = elegirPersona(personas.items)
    if (!persona) {
      return { persona: null, resumen: null, alertas: [], personas: [], turnos: [] }
    }
    const [resumen, alertas, sesiones] = await Promise.all([
      api<Resumen>(`/api/v1/admin/personas/${persona.id}/resumen`),
      api<{ items: AlertaBienestarDTO[] }>(
        `/api/v1/admin/personas/${persona.id}/alertas?limit=5`
      ),
      api<{ items: SesionDTO[] }>(`/api/v1/admin/personas/${persona.id}/sesiones?limit=1`)
    ])
    let turnos: TurnoDTO[] = []
    if (sesiones.items[0]) {
      const paginaTurnos = await api<{ items: TurnoDTO[] }>(
        `/api/v1/admin/sesiones/${sesiones.items[0].id}/turnos?limit=5`
      )
      turnos = paginaTurnos.items
    }
    return {
      persona,
      resumen,
      alertas: alertas.items,
      personas: personas.items,
      turnos
    }
  })

  const persona = carga.datos?.persona
  const resumen = carga.datos?.resumen
  const turnos = carga.datos?.turnos ?? []
  const alertas = carga.datos?.alertas ?? []
  const ultimaPregunta = [...turnos].reverse().find((t) => t.rol === 'ia')
  const ultimaRespuesta = [...turnos].reverse().find((t) => t.rol === 'usuaria')

  return (
    <>
      <NavAdmin />
      <main id="contenido" className="mx-auto max-w-6xl px-4 pb-16 pt-8">
        <Estado
          cargando={carga.cargando}
          error={carga.error}
          vacio={!persona}
          mensajeVacio="Todavía no hay ninguna persona. Crea una desde Ajustes."
          onReintentar={carga.recargar}
        >
          {persona && resumen ? (
            <div className="space-y-8">
              <header className="flex flex-wrap items-end justify-between gap-6">
                <div className="flex items-center gap-4">
                  <Iniciales nombre={persona.nombre} />
                  <div>
                    <p className="eyebrow">Historia de vida</p>
                    <h1 className="titulo-display mt-1 text-[40px] sm:text-[48px]">
                      {persona.nombre}
                    </h1>
                    <p className="mt-2 text-[16px] text-tintaSuave">
                      {persona.fechaNacimiento
                        ? `Nacida el ${formatearDia(persona.fechaNacimiento)} · `
                        : ''}
                      {formatearNumero(resumen.recuerdos)} recuerdos ·{' '}
                      {formatearNumero(resumen.sesiones)}{' '}
                      {resumen.sesiones === 1 ? 'conversación' : 'conversaciones'}
                    </p>
                  </div>
                </div>
                <Link
                  href="/admin/recuerdos"
                  className="boton boton--primario min-h-[52px] px-5 text-[17px]"
                >
                  <Icono nombre="ojo" tamano={20} />
                  <span>Revisar los recuerdos</span>
                </Link>
              </header>

              <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
                <Tarjeta variante="destacada" className="relative overflow-hidden">
                  <span
                    className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-linea"
                    aria-hidden="true"
                  />
                  <p className="eyebrow">La página en curso</p>
                  {ultimaPregunta ? (
                    <blockquote className="mt-4 max-w-[26ch] font-display text-[30px] leading-[1.15] text-tinta sm:text-[34px]">
                      {ultimaPregunta.texto}
                    </blockquote>
                  ) : (
                    <p className="mt-4 max-w-[34ch] font-display text-[28px] leading-tight text-tintaSuave">
                      Todavía no ha empezado la primera conversación.
                    </p>
                  )}
                  <span className="filete mt-6" aria-hidden="true">
                    <span />
                  </span>
                  {ultimaRespuesta?.transcripcion ? (
                    <div className="dicho mt-5 p-4">
                      <p className="text-[14px] font-bold uppercase tracking-[0.12em] text-terracota">
                        Lo que contó
                      </p>
                      <p className="mt-1 text-[18px] leading-relaxed text-tinta">
                        {ultimaRespuesta.transcripcion}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-5 text-[16px] text-tintaSuave">
                      Cuando hable, aquí aparecerá lo último que contó, tal cual lo dijo.
                    </p>
                  )}

                  <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-4">
                    <Cifra etiqueta="Recuerdos" valor={formatearNumero(resumen.recuerdos)} />
                    <Cifra etiqueta="Conversaciones" valor={formatearNumero(resumen.sesiones)} />
                    <Cifra
                      etiqueta="Por revisar"
                      valor={formatearNumero(
                        turnos.filter((t) => t.estado === 'requiere_revision').length
                      )}
                    />
                  </dl>
                </Tarjeta>

                <div className="space-y-6">
                  <Tarjeta titulo="Estado de hoy" kicker="Ahora">
                    <ul className="space-y-3">
                      <li className="flex items-start justify-between gap-3">
                        <span className="text-[16px] text-tintaSuave">Consentimiento</span>
                        <Etiqueta
                          tono={resumen.consentimientoActivo ? 'exito' : 'error'}
                          punto
                        >
                          {resumen.consentimientoActivo ? 'IA permitida' : 'IA bloqueada'}
                        </Etiqueta>
                      </li>
                      <li className="flex items-start justify-between gap-3">
                        <span className="text-[16px] text-tintaSuave">Enlace del móvil</span>
                        <Etiqueta tono={resumen.dispositivoActivo ? 'exito' : 'neutral'} punto>
                          {resumen.dispositivoActivo ? 'Enlace activo' : 'Sin enlace'}
                        </Etiqueta>
                      </li>
                      <li className="flex items-start justify-between gap-3">
                        <span className="text-[16px] text-tintaSuave">Alertas pendientes</span>
                        <Etiqueta tono={resumen.alertasPendientes > 0 ? 'alerta' : 'neutral'} punto>
                          {resumen.alertasPendientes > 0
                            ? `${formatearNumero(resumen.alertasPendientes)} por revisar`
                            : 'Ninguna'}
                        </Etiqueta>
                      </li>
                    </ul>
                  </Tarjeta>

                  <Tarjeta titulo="Alertas de bienestar" kicker="Acompañamiento">
                    {alertas.length === 0 ? (
                      <EstadoVacio icono="escudo" titulo="Sin alertas pendientes">
                        Si en una conversación aparece una señal de angustia, la verás aquí.
                      </EstadoVacio>
                    ) : (
                      <ul className="space-y-3">
                        {alertas.map((alerta) => (
                          <li
                            key={alerta.id}
                            className="rounded-2xl border border-[#E8D6AC] bg-[#FBF3E2] p-3"
                          >
                            <p className="text-[16px] leading-snug text-ambar">{alerta.mensaje}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Tarjeta>
                </div>
              </div>

              <section className="grid gap-6 lg:grid-cols-2">
                <Tarjeta titulo="Accesos rápidos" kicker="Siguiente paso">
                  <div className="space-y-3">
                    {ACCESOS.map((acceso) => (
                      <Link
                        key={acceso.href}
                        href={acceso.href}
                        className="group flex items-start gap-3 rounded-2xl border border-linea bg-papelAlto px-4 py-3 transition-colors hover:border-teal/40 hover:bg-tealClaro/40"
                      >
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-papelHondo text-teal">
                          <Icono nombre={acceso.icono} tamano={18} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[17px] font-bold text-tinta">
                            {acceso.titulo}
                          </span>
                          <span className="mt-0.5 block text-[15px] text-tintaSuave">
                            {acceso.detalle}
                          </span>
                        </span>
                        <span className="mt-1 text-terracota transition-transform group-hover:translate-x-0.5">
                          <Icono nombre="flecha" tamano={18} />
                        </span>
                      </Link>
                    ))}
                  </div>
                </Tarjeta>

                <Tarjeta titulo="Últimos turnos" kicker="Transcripción">
                  {turnos.length === 0 ? (
                    <EstadoVacio icono="micro" titulo="Todavía no hay turnos">
                      Aquí irá lo que se diga en la próxima conversación.
                    </EstadoVacio>
                  ) : (
                    <ol className="space-y-4">
                      {turnos.map((turno) => (
                        <li key={turno.id} className="border-l-2 border-linea pl-4">
                          <p className="text-[13px] font-bold uppercase tracking-[0.12em] text-tintaSuave">
                            {turno.rol === 'usuaria' ? 'Ella' : 'Entrevistadora'}
                          </p>
                          <p className="mt-1 text-[17px] leading-relaxed text-tinta">
                            {turno.rol === 'usuaria' ? turno.transcripcion : turno.texto}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </Tarjeta>
              </section>
            </div>
          ) : null}
        </Estado>
      </main>
    </>
  )
}