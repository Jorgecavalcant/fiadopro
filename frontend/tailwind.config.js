/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Aliases legados ligados aos tokens atuais do Fiado Pro
        ink:    { 900: '#10162F' },
        navy:   { 800: 'var(--fp-brand-pressed)', 700: 'var(--fp-brand)' },
        blue:   { 600: 'var(--fp-brand)' },
        primary: {
          50:  'var(--fp-brand-soft)',
          100: 'var(--fp-brand-soft)',
          500: 'var(--fp-brand)',
          600: 'var(--fp-brand)',
          700: 'var(--fp-brand-pressed)',
        },
        indigo: {
          50: 'var(--fp-brand-soft)',
          100: 'var(--fp-brand-soft)',
          500: 'var(--fp-brand)',
          600: 'var(--fp-brand)',
          700: 'var(--fp-brand-pressed)',
          900: '#1A1A1A',
        },
        slate: {
          50: '#F6F6F4',
          100: '#EFEFEC',
          200: '#E6E6E2',
          400: '#5C5C5C',
          500: '#5C5C5C',
          900: '#1A1A1A',
        },
        red: { 600: '#B3261E', 700: '#B3261E' },
        emerald: { 600: '#1F7A4D', 700: '#1F7A4D' },
        green: { 600: '#1F7A4D', 700: '#1F7A4D' },
        accent: {
          500: 'var(--fp-brand)',
        },
        ice:    { 100: 'var(--fp-brand-soft)' },
        mist:   { 50: 'var(--fp-canvas)' },
        line:   { 200: 'var(--fp-divider)' },
        slate:  { 400: '#5C5C5C', 500: '#65759D' },
        danger: {
          50:  '#F8E8E6',
          100: '#F8E8E6',
          500: '#B3261E',
          600: '#B3261E',
        },
        success: {
          50:  '#EAF6F0',
          500: '#1F7A4D',
          600: '#1F7A4D',
        },
        warning: {
          50: '#FFF6E5',
          500: '#5A3A00',
        },
      },
      fontFamily: {
        sans: ['-apple-system', 'Inter', 'Roboto', 'ui-sans-serif', 'system-ui'],
        data: ['-apple-system', 'Inter', 'Roboto', 'ui-sans-serif', 'system-ui'],
      },
      borderRadius: {
        t42sm: '8px',
        t42md: '14px',
        t42lg: '22px',
        t42xl: '28px',
      },
      boxShadow: {
        t42xs: '0 1px 2px rgba(16,22,47,0.05)',
        t42sm: '0 4px 16px rgba(16,22,47,0.07)',
        t42md: '0 14px 40px rgba(16,22,47,0.10)',
        t42cta: '0 12px 30px rgba(89,103,216,0.30)',
      },
    },
  },
  plugins: [],
}
