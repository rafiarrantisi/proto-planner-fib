import L from 'leaflet'
import type { LineString } from 'geojson'

// Helper Leaflet: konversi koordinat dan pembuatan ikon tanpa aset eksternal.

/** GeoJSON [lng, lat][] -> Leaflet [lat, lng][]. */
export function toLatLngs(coords: ReadonlyArray<[number, number]>): [number, number][] {
  return coords.map(([lng, lat]) => [lat, lng])
}

export function lineToLatLngs(line: LineString): [number, number][] {
  return toLatLngs(line.coordinates as [number, number][])
}

/** Ikon titik order (A / A') sebagai pin berlabel, tanpa file aset. */
export function pointIcon(label: string, color: string): L.DivIcon {
  return L.divIcon({
    className: 'order-point-icon',
    html: `<div style="
      width:26px;height:26px;border-radius:50% 50% 50% 0;
      background:${color};transform:rotate(-45deg);
      border:2px solid #ffffff;box-shadow:0 2px 6px rgba(11,18,32,.35);
      display:flex;align-items:center;justify-content:center;">
      <span style="transform:rotate(45deg);color:#fff;font:600 12px/1 Inter,sans-serif;">${label}</span>
    </div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
  })
}
