import type { Repositorios } from './ports/repositorios.js'
import type { Configuracion } from './config/index.js'
import { RecuerdoFactory } from './domain/recuerdo-factory.js'
import { hashPassword, hashToken } from './services/auth.js'

export interface OpcionesSeed {
  email: string
  password: string
  token: string
  recuerdos: number
  nombre?: string
}

export interface ResultadoSeed {
  personaId: string
  dispositivoToken: string
  familiarEmail: string
  recuerdosCreados: number
}

/**
 * Datos de demostración, claramente identificados como seed. No son
 * textos de relleno: son recuerdos de ejemplo con atributos válidos según el
 * esquema, y se usan para que la aplicación sea usable sin credenciales.
 */
export async function sembrarDemo(
  repos: Repositorios,
  config: Configuracion,
  opciones: OpcionesSeed
): Promise<ResultadoSeed> {
  const nombre = opciones.nombre ?? 'María del Carmen Ruiz'
  const persona = await repos.personas.crear({
    nombre,
    genero: 'femenino',
    fechaNacimiento: new Date('1951-03-12T00:00:00.000Z'),
    biografia:
      'Maestra de escuela primaria jubilada. Nació en un pueblo de la meseta y vive en la ciudad desde su matrimonio.'
  })
  await repos.consentimientos.crear({
    personaId: persona.id,
    version: 1,
    alcance: { conversacionIA: true, audioAlmacenado: true, exportacionFamiliar: true },
    otorgadoEn: new Date(),
    otorgadoPor: null
  })

  const existente = await repos.familiares.obtenerPorEmail(opciones.email)
  if (!existente) {
    await repos.familiares.crear({
      nombre: 'Familiar administrador',
      email: opciones.email,
      passwordHash: hashPassword(opciones.password),
      rol: 'admin'
    })
  }

  const hash = hashToken(opciones.token)
  const tokenExistente = await repos.dispositivos.buscarPorHash(hash)
  if (!tokenExistente) {
    // Misma caducidad que un enlace creado desde el panel: el seed no debe
    // inventarse un enlace eterno.
    const dias = config.limites.seguridad.enlaceDispositivoDias
    await repos.dispositivos.crear({
      personaId: persona.id,
      tokenHash: hash,
      nombre: 'Móvil de la usuaria',
      expiresAt: dias > 0 ? new Date(Date.now() + dias * 24 * 3600 * 1000) : null
    })
  }

  const factory = new RecuerdoFactory(config)
  const etapas = config.preguntas.etapas.map((e) => e.id)
  const tipos = ['anecdota', 'persona', 'objeto', 'carta']
  const textos = [
    'La casa de la calle de la Fuente tenía un patio con un limonero y una pileta de piedra donde se lavaba la ropa.',
    'Mi madre se levantaba antes que nadie para preparar el pan y el café con leche. El olor llegaba hasta la habitación.',
    'En verano íbamos al río con las vecinas y volvíamos con la ropa húmeda y las sandalias llenas de barro.',
    'Aprendí a coser mirando a mi abuela. Ella decía que una costura bien hecha no se ve, pero se nota.',
    'La primera vez que subí a un tren fui con mi padre a la capital. Me pareció que el mundo entero se movía.',
    'En la escuela me tocó leer en voz alta delante de todos. Se me olvidaron las palabras y la maestra me esperó sin prisa.',
    'Cuando nació mi hijo mayor pasamos la noche en el pasillo del hospital, con la maleta preparada y sin dormir.',
    'Los domingos hacíamos una paella en el patio. Cada uno traía algo y nadie se iba sin probar un poco de todo.',
    'Mi marido y yo bailábamos en la plaza con la radio del bar. Él pisaba fuerte y yo me reía para no tropezar.',
    'Años difíciles en los que se estiraba el dinero contando monedas sobre la mesa de la cocina.'
  ]
  const etiquetas = ['familia', 'infancia', 'comida', 'música', 'trabajo', 'viajes', 'amistad', 'duelo']
  let creados = 0
  for (let i = 0; i < opciones.recuerdos; i += 1) {
    const tipo = tipos[i % tipos.length]
    const etapa = etapas[i % etapas.length]
    const atributos: Record<string, unknown> = {
      titulo: (() => {
        // Cortar a 60 caracteres partía palabras por la mitad y el listado
        // parecía roto. Se corta en el último espacio y se marca la elipsis.
        const frase = textos[i % textos.length].split('.')[0]
        if (frase.length <= 60) return frase
        return `${frase.slice(0, 60).replace(/\s+\S*$/, '')}…`
      })(),
      descripcion: textos[i % textos.length],
      etapa,
      fecha: `19${51 + (i % 40)}-0${1 + (i % 9)}-1${i % 9}`,
      etiquetas: [etiquetas[i % etiquetas.length], `recuerdo-${i + 1}`],
      personasMencionadas: ['María del Carmen', i % 2 === 0 ? 'Antonio' : 'Lucía']
    }
    const resultado = factory.crear({ personaId: persona.id, tipo, atributos })
    await repos.recuerdos.crear(resultado.recuerdo)
    creados += 1
  }

  const sesion = await repos.sesiones.crear({ personaId: persona.id, tokenDispositivoId: null })
  await repos.turnos.crear({
    sesionId: sesion.id,
    rol: 'ia',
    estado: 'respondido',
    texto: config.preguntas.preguntas[0].texto
  })

  return {
    personaId: persona.id,
    dispositivoToken: opciones.token,
    familiarEmail: opciones.email,
    recuerdosCreados: creados
  }
}
