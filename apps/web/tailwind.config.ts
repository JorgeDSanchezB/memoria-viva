import type { Config } from 'tailwindcss'

/**
 * Tokens visuales de Memoria Viva.
 *
 * La paleta imita papel de archivo, tinta y un verde de cuaderno de campo; el
 * acento terracota marca lo que se puede tocar sin competir con el verde, que
 * sigue siendo el color de la acción principal. Las sombras van en capas
 * (contacto + difusión) para que las hojas se apoyen en el papel en vez de
 * flotar sobre él.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        crema: '#FAF5EC',
        papel: '#FAF5EC',
        papelHondo: '#F1E8D9',
        papelAlto: '#FFFDF8',
        papelVelado: '#F6EFE2',
        tinta: '#1B1A15',
        tintaSuave: '#4A463C',
        tintaTenue: '#6A6355',
        linea: '#E5DBC9',
        lineaFuerte: '#D3C5AE',
        teal: '#0E4B33',
        tealHondo: '#0A3A27',
        tealClaro: '#E2EDE5',
        terracota: '#A8451F',
        terracotaClaro: '#F6E3D8',
        dorado: '#B8862F',
        doradoClaro: '#E8D6AC',
        ambar: '#8A5A12',
        error: '#8B1E1E'
      },
      fontFamily: {
        sans: ['var(--fuente-texto)', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['var(--fuente-display)', 'Georgia', 'Times New Roman', 'serif']
      },
      borderRadius: {
        '4xl': '2rem'
      },
      boxShadow: {
        papel: '0 1px 1px rgba(27, 26, 21, 0.05), 0 2px 6px -3px rgba(27, 26, 21, 0.1)',
        alzado: '0 1px 2px rgba(27, 26, 21, 0.05), 0 10px 24px -14px rgba(27, 26, 21, 0.22)',
        hondo: '0 2px 4px rgba(27, 26, 21, 0.05), 0 32px 64px -32px rgba(27, 26, 21, 0.32)',
        interior: 'inset 0 1px 0 rgba(255, 253, 248, 0.9)'
      },
      letterSpacing: {
        eyebrow: '0.16em'
      },
      keyframes: {
        subir: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        latido: {
          '0%, 100%': { transform: 'scale(1)', opacity: '1' },
          '50%': { transform: 'scale(1.06)', opacity: '0.85' }
        },
        ondas: {
          '0%': { transform: 'scale(0.92)', opacity: '0.5' },
          '70%': { transform: 'scale(1.45)', opacity: '0' },
          '100%': { opacity: '0' }
        },
        brillo: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' }
        }
      },
      animation: {
        subir: 'subir 0.55s cubic-bezier(0.16, 1, 0.3, 1) both',
        latido: 'latido 2s ease-in-out infinite',
        ondas: 'ondas 2.4s ease-out infinite',
        brillo: 'brillo 1.8s linear infinite'
      }
    }
  },
  plugins: []
}

export default config
