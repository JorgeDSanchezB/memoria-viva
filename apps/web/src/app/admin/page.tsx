'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import type { AlertaBienestarDTO, PersonaDTO, SesionDTO, TurnoDTO } from '@memoria-viva/shared'
import { api, tokenAdmin } from '../../lib/api'
import { useCarga } from '../../lib/useCarga'
import { elegirPersona } from '../../lib/persona'
import { NavAdmin } from '../../components/organisms/NavAdmin'
import { Tarjeta, Etiqueta, Estado } from '../../components/atoms/Tarjeta'

interface Resumen {
  recuerdos: number
  sesiones: number
  alertasPendientes: number
  consentimientoActivo: boolean
  dispositivoActivo: boolean
}

export default function PaginaAdmin() {
  const router = useRouter()
  const token = tokenAdmin()
  useEffect(() => {
    if (!token) router.replace('/admin/login')
  }, [token, router])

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

  return (
    <>
      <NavAdmin />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <h1 className="text-[32px] font-bold">Panel de familia</h1>
        <Estado
          cargando={carga.cargando}
          error={carga.error}
          vacio={!carga.datos?.persona}
          mensajeVacio="Todavía no hay ninguna persona. Crea una desde Ajustes."
          onReintentar={carga.recargar}
        >
          {carga.datos?.persona && carga.datos.resumen ? (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Tarjeta>
                  <p className="text-[18px] text-stone-500">Recuerdos</p>
                  <p className="text-[40px] font-bold">{carga.datos.resumen.recuerdos}</p>
                </Tarjeta>
                <Tarjeta>
                  <p className="text-[18px] text-stone-500">Sesiones</p>
                  <p className="text-[40px] font-bold">{carga.datos.resumen.sesiones}</p>
                </Tarjeta>
                <Tarjeta>
                  <p className="text-[18px] text-stone-500">Alertas pendientes</p>
                  <p className="text-[40px] font-bold">{carga.datos.resumen.alertasPendientes}</p>
                </Tarjeta>
              </div>

              <Tarjeta>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[24px] font-bold">{carga.datos.persona.nombre}</h2>
                    <p className="text-[17px] text-stone-500">
                      Consentimiento{' '}
                      {carga.datos.resumen.consentimientoActivo ? 'activo' : 'revocado o ausente'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Etiqueta tono={carga.datos.resumen.consentimientoActivo ? 'exito' : 'error'}>
                      {carga.datos.resumen.consentimientoActivo ? 'IA permitida' : 'IA bloqueada'}
                    </Etiqueta>
                    <Etiqueta tono={carga.datos.resumen.dispositivoActivo ? 'exito' : 'neutral'}>
                      {carga.datos.resumen.dispositivoActivo
                        ? 'Enlace activo'
                        : 'Sin enlace'}
                    </Etiqueta>
                  </div>
                </div>
              </Tarjeta>

              <div className="grid gap-4 sm:grid-cols-2">
                <Tarjeta>
                  <h2 className="text-[22px] font-bold">Accesos rápidos</h2>
                  <div className="mt-3 flex flex-col gap-2">
                    <Link className="text-[18px] font-semibold text-teal underline" href="/admin/recuerdos">
                      Revisar recuerdos
                    </Link>
                    <Link className="text-[18px] font-semibold text-teal underline" href="/admin/libro">
                      Generar y exportar el libro
                    </Link>
                    <Link className="text-[18px] font-semibold text-teal underline" href="/admin/ajustes">
                      Consentimiento, enlaces y borrado
                    </Link>
                  </div>
                </Tarjeta>
                <Tarjeta>
                  <h2 className="text-[22px] font-bold">Últimos turnos</h2>
                  {carga.datos.turnos.length === 0 ? (
                    <p className="mt-2 text-[17px] text-stone-500">Todavía no hay turnos.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {carga.datos.turnos.map((turno) => (
                        <li key={turno.id} className="rounded-xl bg-stone-50 p-3">
                          <p className="text-[16px] font-semibold text-stone-500">
                            {turno.rol === 'usuaria' ? 'Ella' : 'Entrevistadora'}
                          </p>
                          <p className="text-[17px]">
                            {turno.rol === 'usuaria' ? turno.transcripcion : turno.texto}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Tarjeta>

                <Tarjeta>
                  <h2 className="text-[22px] font-bold">Alertas de bienestar</h2>
                  {carga.datos.alertas.length === 0 ? (
                    <p className="mt-2 text-[17px] text-stone-500">No hay alertas pendientes.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {carga.datos.alertas.map((alerta) => (
                        <li key={alerta.id} className="rounded-xl bg-amber-50 p-3">
                          <p className="text-[17px]">{alerta.mensaje}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Tarjeta>
              </div>
            </>
          ) : null}
        </Estado>
      </main>
    </>
  )
}
