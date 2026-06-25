import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Web Worker memakai format ES module agar Comlink + import dinamis berjalan mulus.
export default defineConfig({
  plugins: [react()],
  worker: {
    format: 'es',
  },
})
