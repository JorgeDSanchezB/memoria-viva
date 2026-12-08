import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        crema: '#FBF7F0',
        tinta: '#1F2937',
        teal: '#0F5132',
        tealClaro: '#E7F2EC',
        ambar: '#B45309',
        error: '#8B1E1E'
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif']
      }
    }
  },
  plugins: []
}

export default config
