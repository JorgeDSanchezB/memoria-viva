import type { Metadata } from 'next'

// Título completo: la plantilla del layout raíz no se aplica a los layouts
// anidados, así que cada pantalla lo escribe entero.
export const metadata: Metadata = { title: 'Conversación · Memoria Viva' }

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
