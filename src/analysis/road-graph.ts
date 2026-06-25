import createGraph from 'ngraph.graph'
import type { Graph } from 'ngraph.graph'
import { aStar } from 'ngraph.path'
import Flatbush from 'flatbush'
import type { RoadGraphData, RoadEdge, RoadNode } from '../types/domain'
import { haversineM } from './geo'
import { HARD_BLOCK_THRESHOLD } from '../config/engine'

// =============================================================================
// Utilitas road graph yang dipakai bersama: generator backbone (bobot = panjang)
// dan engine routing M3 (bobot = biaya). Weight-agnostic dan murni.
// =============================================================================

export interface RoadNodeData {
  lat: number
  lng: number
}

export interface RoadLinkData {
  /** bobot edge sesuai weightFn (panjang atau biaya). */
  weight: number
  lengthM: number
  /** indeks ke RoadGraphData.edges, untuk pemetaan klasifikasi/metode. */
  edgeIndex: number
}

interface OrientedEdge {
  edge: RoadEdge
  /** true bila arah lintasan u->v sama dengan edge.a->edge.b. */
  forward: boolean
  edgeIndex: number
}

export interface RoutingGraph {
  graph: Graph<RoadNodeData, RoadLinkData>
  road: RoadGraphData
  nodeById: Map<number, RoadNode>
  edgeLookup: Map<string, OrientedEdge>
  addedLinks: number
  skippedLinks: number
}

/** Indeks spatial (Flatbush) untuk snap titik ke node jalan terdekat. */
export class NodeIndex {
  private readonly index: Flatbush
  private readonly nodes: ReadonlyArray<RoadNode>

  constructor(nodes: ReadonlyArray<RoadNode>) {
    if (nodes.length === 0) throw new Error('NodeIndex: daftar node kosong')
    this.nodes = nodes
    this.index = new Flatbush(nodes.length)
    for (const n of nodes) this.index.add(n.lng, n.lat, n.lng, n.lat)
    this.index.finish()
  }

  /** Node terdekat ke (lat, lng) berdasarkan jarak haversine. */
  nearest(lat: number, lng: number): { node: RoadNode; distM: number } {
    const ids = this.index.neighbors(lng, lat, 8)
    let best = this.nodes[ids[0]]
    let bestD = haversineM(lat, lng, best.lat, best.lng)
    for (const i of ids) {
      const n = this.nodes[i]
      const d = haversineM(lat, lng, n.lat, n.lng)
      if (d < bestD) {
        bestD = d
        best = n
      }
    }
    return { node: best, distM: bestD }
  }
}

/**
 * Bangun graph routable. weightFn mengembalikan bobot per edge; edge dengan
 * bobot tak-hingga / >= HARD_BLOCK_THRESHOLD di-SKIP (impassable, hard-block).
 */
export function buildRoutingGraph(
  road: RoadGraphData,
  weightFn: (edge: RoadEdge, edgeIndex: number) => number,
): RoutingGraph {
  const graph = createGraph<RoadNodeData, RoadLinkData>()
  const nodeById = new Map<number, RoadNode>()
  for (const n of road.nodes) {
    graph.addNode(n.id, { lat: n.lat, lng: n.lng })
    nodeById.set(n.id, n)
  }

  const edgeLookup = new Map<string, OrientedEdge>()
  let addedLinks = 0
  let skippedLinks = 0
  road.edges.forEach((edge, edgeIndex) => {
    const weight = weightFn(edge, edgeIndex)
    if (!Number.isFinite(weight) || weight >= HARD_BLOCK_THRESHOLD) {
      skippedLinks++
      return
    }
    graph.addLink(edge.a, edge.b, { weight, lengthM: edge.lengthM, edgeIndex })
    edgeLookup.set(`${edge.a}|${edge.b}`, { edge, forward: true, edgeIndex })
    edgeLookup.set(`${edge.b}|${edge.a}`, { edge, forward: false, edgeIndex })
    addedLinks++
  })

  return { graph, road, nodeById, edgeLookup, addedLinks, skippedLinks }
}

export interface RoutedRaw {
  found: boolean
  nodeIds: number[]
  /** polyline [lng, lat] tergabung sepanjang jalur. */
  coords: [number, number][]
  lengthM: number
  /** jumlah bobot link sepanjang jalur (panjang atau biaya, sesuai graph). */
  weight: number
  /** urutan edge yang dilalui beserta orientasinya. */
  edges: OrientedEdge[]
}

function pushCoord(arr: [number, number][], c: [number, number]): void {
  const last = arr[arr.length - 1]
  if (!last || last[0] !== c[0] || last[1] !== c[1]) arr.push(c)
}

/**
 * Cost-weighted A* di atas graph. heuristicRatePerM menjadikan heuristic =
 * haversine * rate, yaitu BATAS BAWAH bobot tersisa (admissible) bila rate
 * adalah rate termurah. Untuk graph berbobot panjang, pakai rate = 1.
 */
export function routePath(
  rg: RoutingGraph,
  fromId: number,
  toId: number,
  heuristicRatePerM: number,
): RoutedRaw {
  const fromNode = rg.nodeById.get(fromId)
  if (fromId === toId && fromNode) {
    return {
      found: true,
      nodeIds: [fromId],
      coords: [[fromNode.lng, fromNode.lat]],
      lengthM: 0,
      weight: 0,
      edges: [],
    }
  }

  const finder = aStar(rg.graph, {
    distance: (_from, _to, link) => link.data.weight,
    heuristic: (from, to) =>
      haversineM(from.data.lat, from.data.lng, to.data.lat, to.data.lng) *
      heuristicRatePerM,
    oriented: false,
  })

  const found = finder.find(fromId, toId)
  if (!found || found.length === 0) {
    return { found: false, nodeIds: [], coords: [], lengthM: 0, weight: 0, edges: [] }
  }

  // ngraph mengembalikan jalur dari target ke source; normalkan ke from->to.
  const nodeIds = found.map((n) => n.id as number)
  if (nodeIds[0] !== fromId) nodeIds.reverse()

  const coords: [number, number][] = []
  const edges: OrientedEdge[] = []
  let lengthM = 0
  let weight = 0
  for (let i = 0; i + 1 < nodeIds.length; i++) {
    const u = nodeIds[i]
    const v = nodeIds[i + 1]
    const oe = rg.edgeLookup.get(`${u}|${v}`)
    if (!oe) {
      // Pengaman: tidak diharapkan; gambar garis lurus antar node.
      const un = rg.nodeById.get(u)
      const vn = rg.nodeById.get(v)
      if (un && vn) {
        pushCoord(coords, [un.lng, un.lat])
        pushCoord(coords, [vn.lng, vn.lat])
        lengthM += haversineM(un.lat, un.lng, vn.lat, vn.lng)
      }
      continue
    }
    const seg = oe.forward ? oe.edge.geom : [...oe.edge.geom].reverse()
    for (const c of seg) pushCoord(coords, c)
    lengthM += oe.edge.lengthM
    const link = rg.graph.getLink(u, v) ?? rg.graph.getLink(v, u)
    weight += link ? link.data.weight : 0
    edges.push(oe)
  }

  return { found: true, nodeIds, coords, lengthM, weight, edges }
}
