import createGraph from 'ngraph.graph'
import type { Graph } from 'ngraph.graph'
import { aStar } from 'ngraph.path'
import { haversineM } from './geo'
import type { RoadRouter } from './routing'
import { addMethodMeters, emptyBreakdown } from './cost-model'
import { BACKBONE_REUSE_PER_M } from '../config/rates'
import { CAPACITY } from '../config/engine'
import type {
  BackboneData,
  BackboneNode,
  BackboneSegment,
  BackbonePath,
  CapacityStatus,
  LatLng,
  MethodBreakdown,
  NodeCandidate,
  PairEvaluation,
  RoutedPath,
  SiteType,
} from '../types/domain'

// =============================================================================
// M4: Pemilihan node berbasis biaya E2E. Bagian algoritmik baru utama.
// Menutup gap pemilihan node berbasis jarak semata, sekaligus menghasilkan dua
// estimasi (naive vs tersegmentasi) yang berparalel dengan desk survey.
// =============================================================================

const STATUS_RANK: Record<CapacityStatus, number> = { ok: 0, tight: 1, none: 2 }

export function worseStatus(a: CapacityStatus, b: CapacityStatus): CapacityStatus {
  return STATUS_RANK[a] >= STATUS_RANK[b] ? a : b
}

/** Status kapasitas port satu node. */
export function portStatus(node: BackboneNode): CapacityStatus {
  const spare = node.portCapacityTotal - node.portCapacityUsed
  if (spare <= 0) return 'none'
  if (spare <= CAPACITY.portTightSpare) return 'tight'
  return 'ok'
}

function strandStatus(minSpare: number): CapacityStatus {
  if (minSpare <= 0) return 'none'
  if (minSpare <= CAPACITY.strandTightSpare) return 'tight'
  return 'ok'
}

function pushCoord(arr: [number, number][], c: [number, number]): void {
  const last = arr[arr.length - 1]
  if (!last || last[0] !== c[0] || last[1] !== c[1]) arr.push(c)
}

interface SegLink {
  seg: BackboneSegment
  forward: boolean
}

/**
 * Cost-weighted A* di atas graph backbone existing. Bobot = panjang * tarif
 * reuse (uniform). Mengembalikan jalur + kapasitas strand terketat. Seluruh
 * segment disertakan (termasuk yang penuh) agar jalur ditemukan; kapasitas
 * dinilai SETELAH, sehingga kandidat dengan jalur termurah pun bisa ditandai
 * 'tight'/'none' (gap kapasitas yang butuh data nyata).
 */
export class BackboneRouter {
  private readonly graph: Graph<{ lat: number; lng: number }, { cost: number }>
  private readonly nodeById: Map<string, BackboneNode>
  private readonly segLookup: Map<string, SegLink>

  constructor(data: BackboneData) {
    this.graph = createGraph<{ lat: number; lng: number }, { cost: number }>()
    this.nodeById = new Map()
    this.segLookup = new Map()
    for (const n of data.nodes) {
      this.graph.addNode(n.id, { lat: n.lat, lng: n.lng })
      this.nodeById.set(n.id, n)
    }
    for (const seg of data.segments) {
      this.graph.addLink(seg.fromNodeId, seg.toNodeId, {
        cost: seg.lengthM * BACKBONE_REUSE_PER_M,
      })
      this.segLookup.set(`${seg.fromNodeId}|${seg.toNodeId}`, { seg, forward: true })
      this.segLookup.set(`${seg.toNodeId}|${seg.fromNodeId}`, { seg, forward: false })
    }
  }

  getNode(id: string): BackboneNode | undefined {
    return this.nodeById.get(id)
  }

  route(fromId: string, toId: string): BackbonePath {
    const fromNode = this.nodeById.get(fromId)
    if (fromId === toId && fromNode) {
      return {
        found: true,
        geometry: { type: 'LineString', coordinates: [[fromNode.lng, fromNode.lat]] },
        lengthM: 0,
        reuseCostIdr: 0,
        segmentIds: [],
        minSpareStrands: Infinity,
        capacityStatus: 'ok',
      }
    }

    const finder = aStar(this.graph, {
      distance: (_f, _t, link) => link.data.cost,
      heuristic: (f, t) =>
        haversineM(f.data.lat, f.data.lng, t.data.lat, t.data.lng) * BACKBONE_REUSE_PER_M,
      oriented: false,
    })
    const found = finder.find(fromId, toId)
    if (!found || found.length === 0) {
      return {
        found: false,
        geometry: { type: 'LineString', coordinates: [] },
        lengthM: 0,
        reuseCostIdr: 0,
        segmentIds: [],
        minSpareStrands: 0,
        capacityStatus: 'none',
      }
    }

    const ids = found.map((n) => n.id as string)
    if (ids[0] !== fromId) ids.reverse()

    const coords: [number, number][] = []
    const segmentIds: string[] = []
    let lengthM = 0
    let reuseCostIdr = 0
    let minSpareStrands = Infinity
    for (let i = 0; i + 1 < ids.length; i++) {
      const link = this.segLookup.get(`${ids[i]}|${ids[i + 1]}`)
      if (!link) continue
      const { seg, forward } = link
      const segCoords = (seg.geometry.coordinates as [number, number][])
      const oriented = forward ? segCoords : [...segCoords].reverse()
      for (const c of oriented) pushCoord(coords, c)
      lengthM += seg.lengthM
      reuseCostIdr += seg.lengthM * BACKBONE_REUSE_PER_M
      const spare = seg.strandsTotal - seg.strandsUsed
      if (spare < minSpareStrands) minSpareStrands = spare
      segmentIds.push(seg.id)
    }

    return {
      found: true,
      geometry: { type: 'LineString', coordinates: coords },
      lengthM,
      reuseCostIdr,
      segmentIds,
      minSpareStrands: minSpareStrands === Infinity ? 0 : minSpareStrands,
      capacityStatus: strandStatus(minSpareStrands),
    }
  }
}

export interface SideCandidate {
  node: BackboneNode
  airDistanceM: number
  /** rute akses titik <-> node (cost-weighted, sadar metode + constraint). */
  access: RoutedPath
}

/**
 * kNN sederhana atas node backbone (N kecil, ~puluhan, sehingga scan linear
 * cukup; untuk N besar gunakan Flatbush). Memfilter siteType + radius, urut
 * jarak udara, ambil limit, lalu rute akses tiap kandidat.
 */
export function findCandidates(
  roadRouter: RoadRouter,
  point: LatLng,
  nodes: ReadonlyArray<BackboneNode>,
  filter: SiteType[] | null,
  radiusKm: number,
  limit: number,
): SideCandidate[] {
  const within = nodes
    .filter((n) => !filter || filter.length === 0 || filter.includes(n.siteType))
    .map((n) => ({ n, d: haversineM(point.lat, point.lng, n.lat, n.lng) }))
    .filter((x) => x.d <= radiusKm * 1000)
    .sort((a, b) => a.d - b.d)
    .slice(0, limit)

  return within.map(({ n, d }) => ({
    node: n,
    airDistanceM: d,
    access: roadRouter.routeAccess(point.lat, point.lng, n.lat, n.lng),
  }))
}

function sumBreakdown(a: MethodBreakdown, b: MethodBreakdown): MethodBreakdown {
  const out = emptyBreakdown()
  addMethodMeters(out, 'aerial', a.aerialM + b.aerialM)
  addMethodMeters(out, 'underground', a.undergroundM + b.undergroundM)
  addMethodMeters(out, 'boring', a.boringM + b.boringM)
  return out
}

export interface SelectionResult {
  sourceCandidates: NodeCandidate[]
  destCandidates: NodeCandidate[]
  winner: PairEvaluation | null
  cheapestIsNotNearestSource: boolean
  cheapestIsNotNearestDest: boolean
}

/**
 * Evaluasi seluruh kombinasi pasangan (Source Si, Destination Dj), urut
 * berdasarkan biaya E2E (bukan jarak), kembalikan kandidat terisi + pemenang.
 */
export function selectBest(
  source: SideCandidate[],
  dest: SideCandidate[],
  backbone: BackboneRouter,
  hasDest: boolean,
): SelectionResult {
  // Per kandidat: lacak pasangan terbaik (min total E2E).
  interface Best {
    total: number
    backboneCost: number
    capacity: CapacityStatus
    otherIndex: number
    bb: BackbonePath | null
  }
  const emptyBest = (): Best => ({
    total: Infinity,
    backboneCost: 0,
    capacity: 'ok',
    otherIndex: -1,
    bb: null,
  })
  const srcBest = source.map(emptyBest)
  const dstBest = dest.map(emptyBest)

  let winner: { total: number; si: number; dj: number; bb: BackbonePath } | null = null

  if (hasDest && dest.length > 0) {
    for (let i = 0; i < source.length; i++) {
      const s = source[i]
      for (let j = 0; j < dest.length; j++) {
        const d = dest[j]
        const bb = backbone.route(s.node.id, d.node.id)
        const feasible = !s.access.flags.noValidPath && !d.access.flags.noValidPath && bb.found
        const total = feasible
          ? s.access.totalCostIdr + bb.reuseCostIdr + d.access.totalCostIdr
          : Infinity
        const capacity = worseStatus(
          worseStatus(portStatus(s.node), portStatus(d.node)),
          bb.capacityStatus,
        )
        if (total < srcBest[i].total) {
          srcBest[i] = { total, backboneCost: bb.reuseCostIdr, capacity, otherIndex: j, bb }
        }
        if (total < dstBest[j].total) {
          dstBest[j] = { total, backboneCost: bb.reuseCostIdr, capacity, otherIndex: i, bb }
        }
        if (winner === null || total < winner.total) {
          winner = { total, si: i, dj: j, bb }
        }
      }
    }
  } else {
    // Tanpa A': E2E = biaya akses saja; kapasitas = port node.
    for (let i = 0; i < source.length; i++) {
      const s = source[i]
      const total = s.access.flags.noValidPath ? Infinity : s.access.totalCostIdr
      srcBest[i] = {
        total,
        backboneCost: 0,
        capacity: portStatus(s.node),
        otherIndex: -1,
        bb: null,
      }
      if (winner === null || total < winner.total) {
        winner = {
          total,
          si: i,
          dj: -1,
          bb: {
            found: true,
            geometry: { type: 'LineString', coordinates: [] },
            lengthM: 0,
            reuseCostIdr: 0,
            segmentIds: [],
            minSpareStrands: Infinity,
            capacityStatus: 'ok',
          },
        }
      }
    }
  }

  const toCandidates = (
    cands: SideCandidate[],
    best: Best[],
  ): { list: NodeCandidate[]; nearestIdx: number; cheapestIdx: number } => {
    let nearestIdx = -1
    let cheapestIdx = -1
    let minAir = Infinity
    let minCost = Infinity
    cands.forEach((c, i) => {
      if (c.airDistanceM < minAir) {
        minAir = c.airDistanceM
        nearestIdx = i
      }
      if (best[i].total < minCost) {
        minCost = best[i].total
        cheapestIdx = i
      }
    })
    const list = cands.map((c, i) => ({
      node: c.node,
      airDistanceM: c.airDistanceM,
      routeDistanceM: c.access.lengthM,
      e2eCostIdr: best[i].total,
      accessCostIdr: c.access.totalCostIdr,
      backboneCostIdr: best[i].backboneCost,
      capacityStatus: best[i].capacity,
      methodBreakdown: c.access.methodBreakdown,
      flags: c.access.flags,
      isNearest: i === nearestIdx,
      isCheapest: i === cheapestIdx,
    }))
    return { list, nearestIdx, cheapestIdx }
  }

  const src = toCandidates(source, srcBest)
  const dst = hasDest
    ? toCandidates(dest, dstBest)
    : { list: [] as NodeCandidate[], nearestIdx: -1, cheapestIdx: -1 }

  let winnerEval: PairEvaluation | null = null
  if (winner) {
    const s = source[winner.si]
    const d = winner.dj >= 0 ? dest[winner.dj] : null
    const emptyPath: RoutedPath = {
      geometry: { type: 'LineString', coordinates: [] },
      lengthM: 0,
      totalCostIdr: 0,
      methodBreakdown: emptyBreakdown(),
      detourRatio: 1,
      flags: { reroutedAroundConstraint: false, noValidPath: false },
    }
    const accessDest = d ? d.access : emptyPath
    winnerEval = {
      sourceId: s.node.id,
      destId: d ? d.node.id : '',
      accessSource: s.access,
      backbone: winner.bb,
      accessDest,
      totalCostIdr: winner.total,
      methodBreakdown: sumBreakdown(s.access.methodBreakdown, accessDest.methodBreakdown),
      capacityStatus: d
        ? worseStatus(
            worseStatus(portStatus(s.node), portStatus(d.node)),
            winner.bb.capacityStatus,
          )
        : portStatus(s.node),
      flags: {
        reroutedAroundConstraint:
          s.access.flags.reroutedAroundConstraint ||
          accessDest.flags.reroutedAroundConstraint,
        noValidPath:
          s.access.flags.noValidPath || accessDest.flags.noValidPath || !winner.bb.found,
      },
    }
  }

  return {
    sourceCandidates: src.list,
    destCandidates: dst.list,
    winner: winnerEval,
    cheapestIsNotNearestSource:
      src.nearestIdx >= 0 && src.cheapestIdx >= 0 && src.nearestIdx !== src.cheapestIdx,
    cheapestIsNotNearestDest:
      dst.nearestIdx >= 0 && dst.cheapestIdx >= 0 && dst.nearestIdx !== dst.cheapestIdx,
  }
}
