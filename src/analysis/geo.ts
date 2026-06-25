// =============================================================================
// Helper geospasial murni. Tanpa dependensi React. Koordinat memakai konvensi
// GeoJSON [lng, lat] kecuali disebut lain.
// =============================================================================

export const EARTH_RADIUS_M = 6_371_000

const DEG2RAD = Math.PI / 180

/** Jarak haversine antar dua titik (lat, lng terpisah), meter. */
export function haversineM(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const dLat = (bLat - aLat) * DEG2RAD
  const dLng = (bLng - aLng) * DEG2RAD
  const la1 = aLat * DEG2RAD
  const la2 = bLat * DEG2RAD
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Jarak haversine antar dua titik [lng, lat]. */
export function haversineLngLat(
  a: readonly [number, number],
  b: readonly [number, number],
): number {
  return haversineM(a[1], a[0], b[1], b[0])
}

/** Panjang total polyline [lng, lat][], meter. */
export function polylineLengthM(coords: ReadonlyArray<[number, number]>): number {
  let total = 0
  for (let i = 0; i + 1 < coords.length; i++) {
    total += haversineLngLat(coords[i], coords[i + 1])
  }
  return total
}

/** Apakah titik [lng, lat] berada dalam bbox [w, s, e, n]. */
export function inBbox(
  lng: number,
  lat: number,
  bbox: readonly [number, number, number, number],
): boolean {
  return lng >= bbox[0] && lng <= bbox[2] && lat >= bbox[1] && lat <= bbox[3]
}
