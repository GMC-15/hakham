/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta de marca Hakham (manual de línea gráfica): espresso ancla oscura,
        // crema lino fondo claro, oro sabio acción primaria (re mapea amber-500/600).
        espresso: '#1A1513',
        hakham: '#1A1513',
        cream: '#F9F6F0',
        sepiaWarm: '#EFE5D3',
        oro: '#E99313',
        oroDark: '#997706',
        oroViejo: '#C59827',
        carbonUi: '#282320',
        amber: {
          500: '#E99313',
          600: '#997706',
        },
      },
      fontFamily: {
        // Display/lectura: Merriweather (serif de marca); UI: Inter.
        serif: ['Merriweather', 'Georgia', '"Times New Roman"', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
