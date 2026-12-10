import type { Config } from 'tailwindcss'

/**
 * Tokens visuales de Memoria Viva.
 *
 * La paleta imita papel de archivo, tinta y un verde de cuaderno de campo; el
 * acento terracota marca lo que se puede tocar sin competir con el verde, que
 * sigue siendo el color de la acción principal.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        crema: '#FAF5EC',
        papel: '#FAF5EC',
        papelHondo: '#F1E8D9',
        papelAlto: '#FFFCF6',
        tinta: '#1B1A15',
        tintaSuave: '#4A463C',
        linea: '#E3D9C8',
        teal: '#0E4B33',
        tealHondo: '#0A3A27',
        tealClaro: '#E2EDE5',
        terracota: '#A8451F',
        terracotaClaro: '#F6E3D8',
        dorado: '#B8862F',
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
        papel: '0 1px 2px rgba(27, 26, 21, 0.04), 0 8px 24px -12px rgba(27, 26, 21, 0.18)',
        alzado: '0 2px 4px rgba(27, 26, 21, 0.06), 0 24px 48px -24px rgba(27, 26, 21, 0.28)',
        interior: 'inset 0 1px 0 rgba(255, 252, 246, 0.6)'
      },
      letterSpacing: {
        eyebrow: '0.16em'
      },
      keyframes: {
        subir: {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        latido: {
          '0%, 100%': { transform: 'scale(1)', opacity: '1' },
          '50%': { transform: 'scale(1.06)', opacity: '0.85' }
        },
        ondas: {
          '0%': { transform: 'scale(0.9)', opacity: '0.55' },
          '70%': { transform: 'scale(1.5)', opacity: '0' },
          '100%': { opacity: '0' }
        },
        brillo: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' }
        }
      },
      animation: {
        subir: 'subir 0.5s cubic-bezier(0.2, 0.7, 0.2, 1) both',
        latido: 'latido 2s ease-in-out infinite',
        ondas: 'ondas 2.2s ease-out infinite',
        brillo: 'brillo 1.6s linear infinite'
      }
    }
  },
  plugins: []
}

export default config