import { Fragment } from 'react'
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip } from 'react-leaflet'
import { useAppStore } from '../../store/useAppStore'
import {
  MAP_CENTER,
  MAP_DEFAULT_ZOOM,
  BASEMAP_URL,
  BASEMAP_ATTRIBUTION,
} from '../../config/area'
import { SITE_TYPE_META } from '../../lib/domain-meta'
import { lineToLatLngs } from '../../lib/leaflet'
import { formatIdrShort } from '../../lib/format'
import { ClickHandler, ConstraintLayer, BackboneSegments } from './shared'
import { MapOverlay } from './MapOverlay'

export function BatchMap() {
  const backbone = useAppStore((s) => s.backbone)
  const constraints = useAppStore((s) => s.constraints)
  const showConstraints = useAppStore((s) => s.showConstraints)
  const showBackbone = useAppStore((s) => s.showBackbone)
  const batchPoints = useAppStore((s) => s.batchPoints)
  const batchResult = useAppStore((s) => s.batchResult)

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={MAP_CENTER}
        zoom={MAP_DEFAULT_ZOOM}
        preferCanvas
        zoomControl={false}
        className="h-full w-full"
      >
        <TileLayer url={BASEMAP_URL} attribution={BASEMAP_ATTRIBUTION} />
        <ClickHandler />

        {showConstraints && constraints ? (
          <ConstraintLayer polygons={constraints.polygons} />
        ) : null}
        {showBackbone && backbone ? <BackboneSegments backbone={backbone} /> : null}

        {/* node backbone sebagai konteks */}
        {backbone
          ? backbone.nodes.map((n) => (
              <CircleMarker
                key={n.id}
                center={[n.lat, n.lng]}
                radius={3.5}
                pathOptions={{
                  color: '#ffffff',
                  weight: 1,
                  fillColor: SITE_TYPE_META[n.siteType].color,
                  fillOpacity: 0.6,
                }}
              />
            ))
          : null}

        {/* hasil cluster */}
        {batchResult
          ? batchResult.clusters.map((c) => (
              <Fragment key={c.id}>
                {c.drops.map((d, i) => (
                  <Polyline
                    key={`${c.id}-drop-${i}`}
                    positions={lineToLatLngs(d.geometry)}
                    pathOptions={{ color: '#059669', weight: 1.5, opacity: 0.7 }}
                  />
                ))}
                {c.feeder.geometry.coordinates.length > 1 ? (
                  <Polyline
                    positions={lineToLatLngs(c.feeder.geometry)}
                    pathOptions={{ color: '#f97316', weight: 3, opacity: 0.9, dashArray: '1 6' }}
                  />
                ) : null}
                <CircleMarker
                  center={[c.distributionPoint.lat, c.distributionPoint.lng]}
                  radius={7}
                  pathOptions={{ color: '#0b1220', weight: 2, fillColor: '#f97316', fillOpacity: 1 }}
                >
                  <Tooltip>
                    <div className="text-xs">
                      <div className="font-semibold">Titik distribusi</div>
                      <div>{c.demandPoints.length} drop</div>
                      <div>Biaya: {formatIdrShort(c.sharedCostIdr)}</div>
                    </div>
                  </Tooltip>
                </CircleMarker>
              </Fragment>
            ))
          : null}

        {/* titik permintaan */}
        {batchPoints.map((p, i) => (
          <CircleMarker
            key={`demand-${i}`}
            center={[p.lat, p.lng]}
            radius={4.5}
            pathOptions={{ color: '#ffffff', weight: 1.5, fillColor: '#7c3aed', fillOpacity: 0.95 }}
          />
        ))}
      </MapContainer>

      <MapOverlay />
    </div>
  )
}
