'use client'

import Link from 'next/link'
import type { AlertaBienestarDTO, PersonaDTO, SesionDTO, TurnoDTO } from '@memoria-viva/shared'
import { api } from '../../lib/api'
import { useCarga } from '../../lib/useCarga'
import { elegirPersona } from '../../lib/persona'
import { formatearDia, formatearNumero } from '../../lib/formato'
import { NavAdmin } from '../../components/organisms/NavAdmin'
import { Tarjeta, Etiqueta, Estado, EstadoVacio, Sello } from '../../components/atoms/Tarjeta'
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
    <div className="px-4 first:pl-0 last:pr-0">
      <dt className="text-[11px] font-bold uppercase tracking-[0.14em] text-tintaTenue">
        {etiqueta}
      </dt>
      <dd className="numero-display mt-1.5 text-[34px] text-tinta">{valor}</dd>
    </div>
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
      <main id="contenido" className="mx-auto max-w-6xl px-4 pb-20 pt-7">
        <Estado
          cargando={carga.cargando}
          error={carga.error}
          vacio={!persona}
          mensajeVacio="Todavía no hay ninguna persona. Crea una desde Ajustes."
          onReintentar={carga.recargar}
        >
          {persona && resumen ? (
            <div className="space-y-9">
              <header className="entra flex flex-wrap items-end justify-between gap-6 border-b border-linea pb-6">
                <div className="flex items-center gap-5">
                  <Sello nombre={persona.nombre} tamano={76} />
                  <div className="min-w-0">
                    <p className="eyebrow">Historia de vida</p>
                    <h1 className="t-hero mt-1.5">{persona.nombre}</h1>
                    <p className="mt-2.5 text-[16px] text-tintaSuave">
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

              <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[1.18fr_0.82fr]">
                <section className="entra entra--1 relative flex h-full flex-col">
                  <p className="eyebrow">La página en curso</p>
                  {ultimaPregunta ? (
                    <blockquote className="mt-4 max-w-[24ch] font-display text-[clamp(30px,3.4vw,44px)] font-medium leading-[1.06] tracking-[-0.025em] text-tinta">
                      {ultimaPregunta.texto}
                    </blockquote>
                  ) : (
                    <p className="mt-4 max-w-[30ch] font-display text-[28px] leading-tight text-tintaSuave">
                      Todavía no ha empezado la primera conversación.
                    </p>
                  )}
                  <span className="filete mt-7" aria-hidden="true">
                    <span />
                  </span>
                  {ultimaRespuesta?.transcripcion ? (
                    <div className="dicho mt-6 p-4">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-terracota">
                        Lo que contó
                      </p>
                      <p className="mt-1.5 text-[18px] leading-relaxed text-tinta">
                        {ultimaRespuesta.transcripcion}
                      </p>
                    </div>
                  ) : (
                    <div className="mt-6 rounded-xl border border-dashed border-lineaFuerte px-4 py-5">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-tintaTenue">
                        Lo que contó
                      </p>
                      <p className="mt-1.5 max-w-[42ch] text-[16px] italic leading-relaxed text-tintaSuave">
                        Cuando hable, aquí aparecerá lo último que contó, tal cual lo dijo.
                      </p>
                    </div>
                  )}

                  <dl className="mt-auto flex divide-x divide-linea border-t border-linea pt-5 lg:mt-10">
                    <Cifra etiqueta="Recuerdos" valor={formatearNumero(resumen.recuerdos)} />
                    <Cifra etiqueta="Conversaciones" valor={formatearNumero(resumen.sesiones)} />
                    <Cifra
                      etiqueta="Por revisar"
                      valor={formatearNumero(
                        turnos.filter((t) => t.estado === 'requiere_revision').length
                      )}
                    />
                  </dl>
                </section>

                <div className="entra entra--2 space-y-6">
                  <Tarjeta titulo="Estado de hoy" kicker="Ahora">
                    <ul className="divide-y divide-linea/80">
                      <li className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                        <span className="text-[16px] text-tintaSuave">Consentimiento</span>
                        <Etiqueta tono={resumen.consentimientoActivo ? 'exito' : 'error'} punto>
                          {resumen.consentimientoActivo ? 'IA permitida' : 'IA bloqueada'}
                        </Etiqueta>
                      </li>
                      <li className="flex items-center justify-between gap-3 py-2.5">
                        <span className="text-[16px] text-tintaSuave">Enlace del móvil</span>
                        <Etiqueta tono={resumen.dispositivoActivo ? 'exito' : 'neutral'} punto>
                          {resumen.dispositivoActivo ? 'Enlace activo' : 'Sin enlace'}
                        </Etiqueta>
                      </li>
                      <li className="flex items-center justify-between gap-3 py-2.5 last:pb-0">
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
                      <div className="flex items-start gap-3 py-1">
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-linea bg-papelHondo text-terracota">
                          <Icono nombre="escudo" tamano={18} />
                        </span>
                        <div>
                          <p className="text-[17px] font-bold text-tinta">Sin alertas pendientes</p>
                          <p className="mt-1 text-[15px] leading-relaxed text-tintaSuave">
                            Si en una conversación aparece una señal de angustia, la verás aquí.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <ul className="space-y-3">
                        {alertas.map((alerta) => (
                          <li
                            key={alerta.id}
                            className="rounded-xl border border-doradoClaro border-l-[3px] border-l-dorado bg-[#FBF3E2] p-3"
                          >
                            <p className="text-[16px] leading-snug text-ambar">{alerta.mensaje}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </Tarjeta>
                </div>
              </div>

              <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[1.18fr_0.82fr]">
                <section className="entra entra--3">
                  <p className="eyebrow">Siguiente paso</p>
                  <h2 className="t-seccion mt-1.5">Accesos rápidos</h2>
                  <div className="mt-4 border-t border-tinta/85">
                    {ACCESOS.map((acceso) => (
                      <Link
                        key={acceso.href}
                        href={acceso.href}
                        className="group flex items-start gap-3.5 border-b border-linea py-4 transition-colors hover:bg-papelAlto/70"
                      >
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-linea bg-papelAlto text-teal transition-colors group-hover:border-teal/35 group-hover:bg-tealClaro">
                          <Icono nombre={acceso.icono} tamano={18} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[17px] font-bold text-tinta">
                            {acceso.titulo}
                          </span>
                          <span className="mt-0.5 block text-[15px] leading-snug text-tintaSuave">
                            {acceso.detalle}
                          </span>
                        </span>
                        <span className="mt-1.5 text-terracota transition-transform group-hover:translate-x-1">
                          <Icono nombre="flecha" tamano={18} />
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>

                <section className="entra entra--4 self-start">
                  <p className="eyebrow">Transcripción</p>
                  <h2 className="t-seccion mt-1.5">Últimos turnos</h2>
                  {turnos.length === 0 ? (
                    <div className="mt-4">
                      <EstadoVacio icono="micro" titulo="Todavía no hay turnos">
                        Aquí irá lo que se diga en la próxima conversación.
                      </EstadoVacio>
                    </div>
                  ) : (
                    <ol
                      className={`mt-5 space-y-5 pl-5 ${
                        turnos.length > 1 ? 'border-l border-linea' : ''
                      }`}
                    >
                      {turnos.map((turno) => (
                        <li key={turno.id} className="relative">
                          <span
                            className={`absolute -left-[25px] top-2 h-2.5 w-2.5 rounded-full border-2 border-papel ${
                              turno.rol === 'usuaria' ? 'bg-terracota' : 'bg-teal'
                            }`}
                            aria-hidden="true"
                          />
                          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-tintaTenue">
                            {turno.rol === 'usuaria' ? 'Ella' : 'Entrevistadora'}
                          </p>
                          <p className="mt-1 text-[17px] leading-relaxed text-tinta">
                            {turno.rol === 'usuaria' ? turno.transcripcion : turno.texto}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              </div>
            </div>
          ) : null}
        </Estado>
      </main>
    </>
  )
}
