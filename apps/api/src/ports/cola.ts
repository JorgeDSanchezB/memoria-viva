export interface TrabajoTurno {
  turnoId: string
  sesionId: string
  intento: number
}

export interface TrabajoLibro {
  personaId: string
  libroId: string
  intento: number
}

export interface PuertoCola {
  encolarProcesarTurno(trabajo: TrabajoTurno): Promise<void>
  encolarGenerarLibro(trabajo: TrabajoLibro): Promise<void>
  cerrar(): Promise<void>
}
