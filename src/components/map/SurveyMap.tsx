import { useMemo } from 'react'
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  Marker,
  Tooltip,
} from 'react-leaflet'
import { useAppStore } from '../../store/useAppStore'
import {
  MAP_CENTER,
  MAP_DEFAULT_ZOOM,
  BASEMAP_URL,
  BASEMAP_ATTRIBUTION,
} from '../../config/area'
import { SITE_TYPE_META } from '../../lib/domain-meta'
import { lineToLatLngs, pointIcon } from '../../lib/leaflet'
import type { BackboneNode } from '../../types/domain'
import { MapOverlay } from './MapOverlay'
import { ClickHandler, ConstraintLayer, BackboneSegments } from './shared'

const NODE_RADIUS: Record<string, number> = {
  P0_HUB: 8,
  DWDM: 6.5,
  METRO_E: 5.5,
  FO_HUB: 4,
}

function NodeMarker({
  node,
  selected,
  isCandidate,
}: {
  node: BackboneNode
  selected: boolean
  isCandidate: boolean
}) {
  const meta = SITE_TYPE_META[node.siteType]
  const spare = node.portCapacityTotal - node.portCapacityUsed
  return (
    <CircleMarker
      center={[node.lat, node.lng]}
      radius={(NODE_RADIUS[node.siteType] ?? 4) + (selected ? 3 : 0)}
      pathOptions={{
        color: selected ? '#0b1220' : isCandidate ? meta.color : '#ffffff',
        weight: selected ? 2.5 : isCandidate ? 2 : 1,
        fillColor: meta.color,
        fillOpacity: isCandidate || selected ? 0.95 : 0.7,
      }}
    >
      <Tooltip>
        <div className="text-xs">
          <div className="font-semibold">{node.name}</div>
          <div className="font-mono text-[10px] text-ink-subtle">{node.id}</div>
          <div>{meta.label}</div>
          <div>
            Port: {node.portCapacityUsed}/{node.portCapacityTotal}{' '}
            <span className="text-ink-subtle">(spare {spare})</span>
          </div>
        </div>
      </Tooltip>
    </CircleMarker>
  )
}

export function SurveyMap() {
  const backbone = useAppStore((s) => s.backbone)
  const constraints = useAppStore((s) => s.constraints)
  const showConstraints = useAppStore((s) => s.showConstraints)
  const showBackbone = useAppStore((s) => s.showBackbone)
  const a = useAppStore((s) => s.a)
  const aprime = useAppStore((s) => s.aprime)
  const result = useAppStore((s) => s.result)
  const selectedPair = useAppStore((s) => s.selectedPair)
  const selectedSourceId = useAppStore((s) => s.selectedSourceId)
  const selectedDestId = useAppStore((s) => s.selectedDestId)

  const candidateIds = useMemo(() => {
    const set = new Set<string>()
    result?.sourceCandidates.forEach((c) => set.add(c.node.id))
    result?.destCandidates.forEach((c) => set.add(c.node.id))
    return set
  }, [result])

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

        {/* Jalur pemenang / pasangan terpilih */}
        {selectedPair ? (
          <>
            {selectedPair.accessSource.geometry.coordinates.length > 1 ? (
              <Polyline
                positions={lineToLatLngs(selectedPair.accessSource.geometry)}
                pathOptions={{ color: '#1d4ed8', weight: 4, opacity: 0.9 }}
              />
            ) : null}
            {selectedPair.backbone.geometry.coordinates.length > 1 ? (
              <Polyline
                positions={lineToLatLngs(selectedPair.backbone.geometry)}
                pathOptions={{ color: '#f97316', weight: 4, opacity: 0.9, dashArray: '1 6' }}
              />
            ) : null}
            {selectedPair.accessDest.geometry.coordinates.length > 1 ? (
              <Polyline
                positions={lineToLatLngs(selectedPair.accessDest.geometry)}
                pathOptions={{ color: '#1d4ed8', weight: 4, opacity: 0.9 }}
              />
            ) : null}
          </>
        ) : null}

        {backbone
          ? backbone.nodes.map((node) => (
              <NodeMarker
                key={node.id}
                node={node}
                selected={node.id === selectedSourceId || node.id === selectedDestId}
                isCandidate={candidateIds.has(node.id)}
              />
            ))
          : null}

        {a ? <Marker position={[a.lat, a.lng]} icon={pointIcon('A', '#1d4ed8')} /> : null}
        {aprime ? (
          <Marker position={[aprime.lat, aprime.lng]} icon={pointIcon('A’', '#7c3aed')} />
        ) : null}
      </MapContainer>

      <MapOverlay />
    </div>
  )
}
