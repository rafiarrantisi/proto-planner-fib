import { useMemo } from 'react'
import { GeoJSON, Polyline, useMapEvents } from 'react-leaflet'
import type { FeatureCollection } from 'geojson'
import type { PathOptions } from 'leaflet'
import { useAppStore } from '../../store/useAppStore'
import { lineToLatLngs } from '../../lib/leaflet'
import type { BackboneData, ConstraintPolygon } from '../../types/domain'

function constraintStyle(p: { severity: string; category: string }): PathOptions {
  if (p.severity === 'hard') {
    return { color: '#b91c1c', weight: 1, fillColor: '#b91c1c', fillOpacity: 0.16 }
  }
  const color =
    p.category === 'river' ? '#3b82f6' : p.category === 'rail_row' ? '#8b5cf6' : '#0ea5e9'
  return { color, weight: 0.6, fillColor: color, fillOpacity: 0.1 }
}

export function ClickHandler() {
  const handleMapClick = useAppStore((s) => s.handleMapClick)
  useMapEvents({
    click(e) {
      handleMapClick({ lat: e.latlng.lat, lng: e.latlng.lng })
    },
  })
  return null
}

export function ConstraintLayer({ polygons }: { polygons: ConstraintPolygon[] }) {
  const fc = useMemo<FeatureCollection>(
    () => ({
      type: 'FeatureCollection',
      features: polygons.map((p) => ({
        type: 'Feature',
        properties: { severity: p.severity, category: p.category },
        geometry: p.geometry,
      })),
    }),
    [polygons],
  )
  return (
    <GeoJSON
      data={fc}
      style={(f) =>
        constraintStyle(
          (f?.properties as { severity: string; category: string }) ?? {
            severity: 'soft',
            category: 'toll_row',
          },
        )
      }
    />
  )
}

export function BackboneSegments({ backbone }: { backbone: BackboneData }) {
  return (
    <>
      {backbone.segments.map((seg) => (
        <Polyline
          key={seg.id}
          positions={lineToLatLngs(seg.geometry)}
          pathOptions={{ color: '#94a3b8', weight: 1.5, opacity: 0.5 }}
        />
      ))}
    </>
  )
}
