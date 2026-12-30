/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        display: ['"Outfit"', '"DM Sans"', 'sans-serif'],
      },
      colors: {
        navy: {
          950: '#070b18',
          900: '#0b1121',
          850: '#0f172a',
          800: '#131d35',
          700: '#1e293b',
        },
        accent: {
          purple: '#8b5cf6',
          cyan: '#06b6d4',
          indigo: '#6366f1',
        },
        vivo: {
          50: '#eef4ff',
          100: '#dbe8ff',
          200: '#bfd7ff',
          500: '#6366f1',
          600: '#4f46e5',
          700: '#4338ca',
          900: '#0b1121',
        },
      },
    },
  },
  plugins: [],
};
