/** @type {import('tailwindcss').Config} */
// Kolory pochodzą ze zmiennych CSS (src/index.css), dzięki czemu działa motyw ciemny i jasny.
const c = (name) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      borderRadius: { md: '0.75rem', lg: '1rem', xl: '1.25rem' },
      colors: {
        paper: c('paper'),
        surface: c('surface'),
        surface2: c('surface2'),
        ink: c('ink'),
        muted: c('muted'),
        steel: c('steel'),
        onaccent: c('onaccent'),
        pine: { DEFAULT: c('pine'), dark: c('pine-dark'), tint: c('pine-tint') },
        signal: { DEFAULT: c('signal'), tint: c('signal-tint') },
        brick: { DEFAULT: c('brick'), tint: c('brick-tint') },
        ai: { DEFAULT: c('ai'), tint: c('ai-tint') },
        good: { DEFAULT: c('good'), tint: c('good-tint') },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
