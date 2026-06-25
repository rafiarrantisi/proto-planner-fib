/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      colors: {
        ink: {
          DEFAULT: '#0b1220',
          soft: '#1f2937',
          muted: '#4b5563',
          subtle: '#6b7280',
        },
        paper: {
          DEFAULT: '#f7f8fb',
          card: '#ffffff',
          sunken: '#eef1f6',
        },
        line: {
          DEFAULT: '#e3e7ef',
          strong: '#cbd2de',
        },
        brand: {
          DEFAULT: '#1d4ed8',
          soft: '#dbeafe',
        },
        // Warna per Site Type (selaras legend desk survey)
        site: {
          p0: '#7c3aed', // P0 Hub
          dwdm: '#0891b2', // DWDM
          metro: '#2563eb', // Metro-E
          fo: '#059669', // FO Hub
        },
        // Warna per metode konstruksi
        method: {
          aerial: '#16a34a',
          underground: '#d97706',
          boring: '#dc2626',
        },
        constraint: {
          hard: '#b91c1c',
          soft: '#ca8a04',
        },
        capacity: {
          ok: '#059669',
          tight: '#d97706',
          none: '#dc2626',
        },
      },
      boxShadow: {
        editorial: '0 1px 2px rgba(11,18,32,0.05), 0 4px 14px rgba(11,18,32,0.05)',
        floatCard: '0 8px 30px rgba(11,18,32,0.10)',
      },
    },
  },
  plugins: [],
}
