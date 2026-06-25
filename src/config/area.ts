// =============================================================================
// Area studi. Satu tempat untuk mengganti geografi prototype dengan satu edit.
// bbox Jakarta Selatan: Cilandak, Kebayoran Lama, Pondok Indah, Pasar Minggu,
// hingga Bintaro, agar VP langsung mengenali geografinya.
// =============================================================================

/** [west, south, east, north] dalam derajat. */
export const STUDY_BBOX: [number, number, number, number] = [
  106.74, // west
  -6.315, // south
  106.835, // east
  -6.235, // north
]

export interface NamedPlace {
  key: string
  label: string
  lat: number
  lng: number
}

/**
 * Anchor area untuk penempatan node backbone sintetis (di dekat jalan utama)
 * dan untuk titik contoh demo. Koordinat indikatif, bukan posisi aset nyata.
 */
export const ANCHORS: NamedPlace[] = [
  { key: 'lebak_bulus', label: 'Lebak Bulus', lat: -6.2895, lng: 106.775 },
  { key: 'cilandak', label: 'Cilandak', lat: -6.2885, lng: 106.7985 },
  { key: 'fatmawati', label: 'Fatmawati', lat: -6.293, lng: 106.797 },
  { key: 'pondok_indah', label: 'Pondok Indah', lat: -6.266, lng: 106.784 },
  { key: 'kebayoran_lama', label: 'Kebayoran Lama', lat: -6.247, lng: 106.783 },
  { key: 'pasar_minggu', label: 'Pasar Minggu', lat: -6.296, lng: 106.822 },
  { key: 'bintaro', label: 'Bintaro', lat: -6.268, lng: 106.748 },
  { key: 'pondok_pinang', label: 'Pondok Pinang', lat: -6.276, lng: 106.768 },
]

/**
 * Titik contoh demo. Dipilih agar menampilkan kasus "kandidat termurah BUKAN
 * yang terdekat" secara jelas: dari Pondok Pinang ke Bintaro, node terdekat
 * jauh lebih mahal end to end daripada node sedikit lebih jauh.
 */
export const DEMO_POINT_A: NamedPlace = {
  key: 'demo_a',
  label: 'Pondok Pinang (contoh A)',
  lat: -6.275,
  lng: 106.7717,
}

export const DEMO_POINT_APRIME: NamedPlace = {
  key: 'demo_aprime',
  label: 'Bintaro (contoh A’)',
  lat: -6.268,
  lng: 106.748,
}

/**
 * Contoh permintaan batch (deterministik): dua gugus berdekatan agar clustering
 * memecah menjadi beberapa titik distribusi bersama. Koordinat indikatif.
 */
export const BATCH_EXAMPLE: Array<{ lat: number; lng: number }> = [
  // gugus Cilandak
  { lat: -6.2868, lng: 106.7972 },
  { lat: -6.2875, lng: 106.7991 },
  { lat: -6.2884, lng: 106.7978 },
  { lat: -6.2892, lng: 106.7995 },
  { lat: -6.2879, lng: 106.8008 },
  { lat: -6.2897, lng: 106.7983 },
  { lat: -6.2865, lng: 106.7995 },
  // gugus Pondok Indah
  { lat: -6.2648, lng: 106.7836 },
  { lat: -6.2659, lng: 106.7851 },
  { lat: -6.2671, lng: 106.7829 },
  { lat: -6.2663, lng: 106.7845 },
  { lat: -6.2652, lng: 106.7822 },
  { lat: -6.2677, lng: 106.7848 },
]

/** Pusat peta default. */
export const MAP_CENTER: [number, number] = [
  (STUDY_BBOX[1] + STUDY_BBOX[3]) / 2,
  (STUDY_BBOX[0] + STUDY_BBOX[2]) / 2,
]

export const MAP_DEFAULT_ZOOM = 13

/** Basemap netral CartoDB Positron. */
export const BASEMAP_URL =
  'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png'
export const BASEMAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
