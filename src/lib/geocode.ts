import type { LatLng } from '../types/domain'
import { STUDY_BBOX } from '../config/area'

// Geocoding opsional via Nominatim, dibatasi ke bbox area studi. BUKAN jalur
// kritis: bila gagal atau rate-limited, kembalikan null dan UI jatuh ke input
// koordinat / klik peta.
export async function geocode(query: string): Promise<LatLng | null> {
  const q = query.trim()
  if (!q) return null
  const [w, s, e, n] = STUDY_BBOX
  const url =
    'https://nominatim.openstreetmap.org/search' +
    `?format=json&limit=1&viewbox=${w},${n},${e},${s}&bounded=1&q=${encodeURIComponent(q)}`
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' } })
    if (!res.ok) return null
    const arr = (await res.json()) as Array<{ lat: string; lon: string }>
    if (Array.isArray(arr) && arr[0]) {
      return { lat: parseFloat(arr[0].lat), lng: parseFloat(arr[0].lon) }
    }
    return null
  } catch {
    return null
  }
}
