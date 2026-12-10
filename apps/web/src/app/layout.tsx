import type { Metadata, Viewport } from 'next'
import './globals.css'
import RegistroServiceWorker from '../components/RegistroServiceWorker'

export const metadata: Metadata = {
  title: 'Memoria Viva',
  description:
    'Conversaciones guiadas para reconstruir la historia de vida de una persona querida.',
  manifest: '/manifest.webmanifest'
}

export const viewport: Viewport = {
  themeColor: '#0F5132',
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
    <html lang="es">
      <body>
        {children}
        <RegistroServiceWorker />
      </body>
    </html>
  )
}
