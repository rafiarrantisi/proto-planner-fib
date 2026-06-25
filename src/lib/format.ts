// Helper format angka untuk UI. Tanpa em dash di mana pun.

/** Rupiah penuh, mis. "Rp 1.234.567". */
export function formatIdr(v: number): string {
  if (!Number.isFinite(v)) return 'tidak tersedia'
  return 'Rp ' + Math.round(v).toLocaleString('id-ID')
}

/** Rupiah ringkas, mis. "Rp 1,23 mly" atau "Rp 315 jt". */
export function formatIdrShort(v: number): string {
  if (!Number.isFinite(v)) return 'n/a'
  if (Math.abs(v) >= 1e9) return 'Rp ' + (v / 1e9).toFixed(2) + ' mly'
  if (Math.abs(v) >= 1e6) return 'Rp ' + (v / 1e6).toFixed(0) + ' jt'
  if (Math.abs(v) >= 1e3) return 'Rp ' + (v / 1e3).toFixed(0) + ' rb'
  return 'Rp ' + Math.round(v).toString()
}

/** Jarak ringkas: meter di bawah 1 km, selebihnya km. */
export function formatDist(m: number): string {
  if (!Number.isFinite(m)) return 'n/a'
  if (m < 1000) return Math.round(m) + ' m'
  return (m / 1000).toFixed(2) + ' km'
}

export function formatKm(m: number): string {
  return (m / 1000).toFixed(2) + ' km'
}

export function formatPct(v: number): string {
  return v.toFixed(1) + '%'
}

/** Koordinat ringkas, mis. "-6.2885, 106.7985". */
export function formatLatLng(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`
}
