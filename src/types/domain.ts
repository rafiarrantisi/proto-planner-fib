import type { LineString, Polygon } from 'geojson'

// =============================================================================
// Tipe domain inti. Dipakai bersama oleh generator data (Node) dan engine
// analisis (browser/worker). Murni tipe, tanpa dependensi runtime.
// =============================================================================

/** Hierarki Site Type, dari hub inti hingga node akses. */
export type SiteType = 'P0_HUB' | 'DWDM' | 'METRO_E' | 'FO_HUB'

/** Metode konstruksi pemasangan fiber. */
export type InstallMethod = 'aerial' | 'underground' | 'boring'

/** Tingkat keparahan kendala. */
export type Severity = 'hard' | 'soft'

/** Asal-usul data untuk tabel provenance. */
export type Provenance = 'real_osm' | 'approximated'

/** Status kapasitas hasil evaluasi jalur. */
export type CapacityStatus = 'ok' | 'tight' | 'none'

// -----------------------------------------------------------------------------
// Road graph (nyata, derived dari OpenStreetMap)
// -----------------------------------------------------------------------------

export interface RoadNode {
  id: number
  lat: number
  lng: number
}

export interface RoadEdge {
  /** id node ujung A (referensi RoadNode.id). */
  a: number
  /** id node ujung B. */
  b: number
  /** panjang sepanjang geometri, meter. */
  lengthM: number
  /** OSM highway tag, dasar penentuan metode konstruksi default. */
  highway: string
  /** polyline [lng, lat] dari A ke B, termasuk shape point hasil kompresi degree-2. */
  geom: [number, number][]
}

export interface RoadGraphData {
  /** [west, south, east, north] */
  bbox: [number, number, number, number]
  nodes: RoadNode[]
  edges: RoadEdge[]
  meta: {
    generatedAt: string
    source: string
    nodeCount: number
    edgeCount: number
    /** node degree-2 yang dikompres saat build. */
    compressedNodes: number
  }
}

// -----------------------------------------------------------------------------
// Backbone network (sintetis, terstruktur menyerupai data nyata)
// -----------------------------------------------------------------------------

export interface BackboneNode {
  /** format menyerupai data nyata, mis. "12JKS0331". */
  id: string
  /** mis. "CILANDAKKKO1_CM". */
  name: string
  siteType: SiteType
  lat: number
  lng: number
  /** total port/kapasitas terminasi. */
  portCapacityTotal: number
  /** port terpakai; spare = total - used. */
  portCapacityUsed: number
}

export interface BackboneSegment {
  id: string
  fromNodeId: string
  toNodeId: string
  /** di-route mengikuti jalan, bukan garis lurus. */
  geometry: LineString
  lengthM: number
  /** total core/strand pada kabel. */
  strandsTotal: number
  /** strand terpakai; spare = total - used (kapasitas riil). */
  strandsUsed: number
  installMethod: InstallMethod
}

export interface BackboneData {
  nodes: BackboneNode[]
  segments: BackboneSegment[]
  meta: {
    generatedAt: string
    seed: string
    nodeCount: number
    segmentCount: number
  }
}

// -----------------------------------------------------------------------------
// Constraint polygons (nyata derived + aproksimasi)
// -----------------------------------------------------------------------------

export type ConstraintCategory =
  | 'river'
  | 'rail_row'
  | 'toll_row'
  | 'restricted'
  | (string & {})

export interface ConstraintPolygon {
  id: string
  category: ConstraintCategory
  severity: Severity
  /** metode yang dipaksakan bila soft; null bila tidak memaksa. */
  methodForce: 'underground' | 'boring' | null
  /** pengali biaya bila soft. */
  costMultiplier: number
  provenance: Provenance
  geometry: Polygon
}

export interface ConstraintData {
  polygons: ConstraintPolygon[]
  meta: {
    generatedAt: string
    realCount: number
    approximatedCount: number
  }
}

// -----------------------------------------------------------------------------
// Tipe hasil engine (lintas modul: routing, node-selection, UI)
// -----------------------------------------------------------------------------

/** Rincian panjang per metode konstruksi, meter. */
export interface MethodBreakdown {
  aerialM: number
  undergroundM: number
  boringM: number
}

/** Hasil routing satu segmen (M3). */
export interface RoutedPath {
  geometry: LineString
  lengthM: number
  totalCostIdr: number
  methodBreakdown: MethodBreakdown
  /** lengthM dibagi jarak garis lurus; proksi keterbatasan koridor. */
  detourRatio: number
  flags: {
    reroutedAroundConstraint: boolean
    /** true bila tidak ada jalur valid sama sekali. */
    noValidPath: boolean
  }
}

// -----------------------------------------------------------------------------
// Pemilihan node berbasis biaya E2E (M4)
// -----------------------------------------------------------------------------

export interface LatLng {
  lat: number
  lng: number
}

/** Hasil routing pada backbone existing (reuse spare strands). */
export interface BackbonePath {
  found: boolean
  geometry: LineString
  lengthM: number
  reuseCostIdr: number
  /** id segment yang dilalui. */
  segmentIds: string[]
  /** spare strand minimum sepanjang jalur (kapasitas riil terketat). */
  minSpareStrands: number
  capacityStatus: CapacityStatus
}

/** Kandidat node pada salah satu tabel (Source dekat A, atau Destination dekat A'). */
export interface NodeCandidate {
  node: BackboneNode
  airDistanceM: number
  routeDistanceM: number
  /** total biaya E2E pasangan terbaik kandidat ini (diisi setelah evaluasi). */
  e2eCostIdr: number
  accessCostIdr: number
  backboneCostIdr: number
  capacityStatus: CapacityStatus
  methodBreakdown: MethodBreakdown
  flags: { reroutedAroundConstraint: boolean; noValidPath: boolean }
  /** true bila kandidat ini adalah yang terdekat namun BUKAN yang termurah. */
  isNearest: boolean
  isCheapest: boolean
}

/** Evaluasi satu pasangan (Source Si, Destination Dj). */
export interface PairEvaluation {
  sourceId: string
  destId: string
  accessSource: RoutedPath // A -> Si
  backbone: BackbonePath // Si -> Dj
  accessDest: RoutedPath // Dj -> A'
  totalCostIdr: number
  /** rincian metode untuk pembangunan BARU (akses) saja; backbone = reuse. */
  methodBreakdown: MethodBreakdown
  capacityStatus: CapacityStatus
  flags: { reroutedAroundConstraint: boolean; noValidPath: boolean }
}

/** Estimasi naive vs tersegmentasi yang berparalel dengan desk survey. */
export interface EstimateComparison {
  naive: RoutedPath
  segmentedTotalIdr: number
  segmentedAccessIdr: number
  segmentedBackboneIdr: number
  segmentedBreakdown: MethodBreakdown
  savingIdr: number
  savingPct: number
}

/** Hasil lengkap satu order desk survey. */
export interface DeskSurveyResult {
  sourceCandidates: NodeCandidate[]
  destCandidates: NodeCandidate[]
  winner: PairEvaluation | null
  estimate: EstimateComparison
  cheapestIsNotNearestSource: boolean
  cheapestIsNotNearestDest: boolean
  hasDestination: boolean
}

// -----------------------------------------------------------------------------
// Optimasi cluster (M5, mode batch)
// -----------------------------------------------------------------------------

export interface ClusterDrop {
  geometry: LineString
  lengthM: number
  costIdr: number
}

export interface ClusterResult {
  id: string
  /** titik distribusi bersama (centroid yang di-snap ke node jalan valid). */
  distributionPoint: LatLng
  demandPoints: LatLng[]
  feeder: {
    geometry: LineString
    lengthM: number
    costIdr: number
    toNodeId: string
    capacityStatus: CapacityStatus
  }
  drops: ClusterDrop[]
  sharedCostIdr: number
  radiusM: number
}

export interface BatchResult {
  clusters: ClusterResult[]
  /** rute akses independen tiap permintaan (untuk pembanding). */
  independentRoutes: Array<{ geometry: LineString; costIdr: number }>
  sharedTotalIdr: number
  independentTotalIdr: number
  savingIdr: number
  savingPct: number
}

export interface BatchInput {
  points: LatLng[]
}
