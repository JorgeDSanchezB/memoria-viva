import type { Metadata, Viewport } from 'next'
import { Atkinson_Hyperlegible, Fraunces } from 'next/font/google'
import './globals.css'
import RegistroServiceWorker from '../components/RegistroServiceWorker'

/**
 * Dos voces tipográficas:
 * - Atkinson Hyperlegible (Braille Institute) para todo el texto: está diseñada
 *   para baja visión y distingue caracteres que se confunden (l/I/1, O/0).
 * - Fraunces para titulares y cifras: una serif cálida, de libro antiguo, que
 *   da carácter sin restar legibilidad.
 * Las fuentes se autoalojan en el build, así que `font-src 'self'` sigue en pie.
 */
const texto = Atkinson_Hyperlegible({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--fuente-texto',
  display: 'swap'
})

const display = Fraunces({
  subsets: ['latin'],
  variable: '--fuente-display',
  display: 'swap',
  axes: ['SOFT', 'WONK']
})

export const metadata: Metadata = {
  title: 'Memoria Viva',
  description:
    'Conversaciones guiadas para reconstruir la historia de vida de una persona querida.',
  manifest: '/manifest.webmanifest'
}

export const viewport: Viewport = {
  themeColor: '#0E4B33',
  width: 'device-width',
  initialScale: 1
}

/**
 * Las páginas se renderizan por petición para que Next pueda poner en cada
 * script el nonce de la CSP que genera el middleware. Con HTML prerenderizado
 * el nonce no existe al construir y todos los scripts quedarían bloqueados.
 */
export const dynamic = 'force-dynamic'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${texto.variable} ${display.variable}`}>
      <body>
        <a href="#contenido" className="saltar">
          Saltar al contenido
        </a>
        {children}
        <RegistroServiceWorker />
      </body>
    </html>
  )
}