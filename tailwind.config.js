/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './privacy/index.html', './*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans Variable"', '"Noto Sans TC Variable"', '"PingFang TC"', '"Microsoft JhengHei"', 'system-ui', 'sans-serif'],
      },
      colors: {
        sidebar: 'rgb(var(--color-sidebar) / <alpha-value>)',
        background: 'rgb(var(--color-background) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        primary: 'rgb(var(--color-primary) / <alpha-value>)',
        'on-primary': 'rgb(var(--color-on-primary) / <alpha-value>)',
        secondary: 'rgb(var(--color-secondary) / <alpha-value>)',
        'text-primary': 'rgb(var(--color-text-primary) / <alpha-value>)',
        'text-secondary': 'rgb(var(--color-text-secondary) / <alpha-value>)',
        ink: 'rgb(var(--color-ink) / <alpha-value>)',
        marker: 'rgb(var(--color-marker) / <alpha-value>)',
        'marker-soft': 'rgb(var(--color-marker-soft) / <alpha-value>)',
        'on-marker': 'rgb(var(--color-on-marker) / <alpha-value>)',
        won: 'rgb(var(--color-won) / <alpha-value>)',
        // The warning ramps, tuned to sit beside the ink green.
        rose: { 300: '#e39588', 400: '#ec9486', 500: '#c8432e', 600: '#b93a26', 700: '#a03320', 900: '#561b11' },
        amber: { 300: '#ffde59', 400: '#ffd22e', 700: '#7d5f00', 800: '#5c4600' },
        emerald: { 400: '#8db4d9', 600: '#1f5b94' },
        border: 'rgb(var(--color-border) / <alpha-value>)',
      },
    },
  },
  plugins: [],
};
