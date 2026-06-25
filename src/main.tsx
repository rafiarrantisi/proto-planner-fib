import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'leaflet/dist/leaflet.css'
import './index.css'
import App from './App.tsx'

const rootEl = document.getElementById('root')
if (!rootEl) throw new Error('Elemen #root tidak ditemukan')

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
