import type { RoadGraphData, RoutedPath, MethodBreakdown, InstallMethod } from '../types/domain'
import { haversineM } from './geo'
import { NodeIndex, buildRoutingGraph, routePath, type RoutingGraph } from './road-graph'
import { ConstraintIndex } from './constraints'
import {
  classifyAndCost,
  emptyBreakdown,
  addMethodMeters,
  type RateTable,
} from './cost-model'
import { ACCESS_RATE_PER_M, ACCESS_RATE_MIN_PER_M, NAIVE_FLAT_PER_M } from '../config/rates'
import { HARD_BLOCK_COST } from '../config/engine'

// =============================================================================
// M3: Cost-weighted A*. Menutup gap optimalitas pathfinding yang tidak transparan.
//
// Bobot edge = biaya dari M1 (yang sudah memasukkan M2). Heuristic = haversine *
// rate termurah, yaitu batas bawah biaya tersisa (admissible) → A* mengembalikan
// jalur BIAYA-minimum, bukan sekadar jalur terpendek. Edge hard-block di-skip
// sehingga rute otomatis memutar; noValidPath adalah sinyal feasibility eksplisit.
//
// RoadRouter membangun dua graph sekali: cost-weighted (estimasi tersegmentasi)
// dan length-weighted (estimasi naive). Keduanya men-skip edge hard yang sama.
// =============================================================================

interface EdgeClass {
  method: InstallMethod
  cost: number
  blocked: boolean
}

function dedupePush(arr: [number, number][], c: [number, number]): void {
  const last = arr[arr.length - 1]
  if (!last || last[0] !== c[0] || last[1] !== c[1]) arr.push(c)
}

export class RoadRouter {
  private readonly road: RoadGraphData
  private readonly constraints: ConstraintIndex
  private readonly rates: RateTable
  private readonly nodeIndex: NodeIndex
  private readonly edgeClass: EdgeClass[]
  private readonly costGraph: RoutingGraph
  private readonly lengthGraph: RoutingGraph

  constructor(
    road: RoadGraphData,
    constraints: ConstraintIndex,
    rates: RateTable = ACCESS_RATE_PER_M,
  ) {
    this.road = road
    this.constraints = constraints
    this.rates = rates
    this.nodeIndex = new NodeIndex(road.nodes)

    // Klasifikasi setiap edge sekali (metode, biaya, blocked).
    this.edgeClass = road.edges.map((edge) => {
      const ec = constraints.classifyEdge(edge)
      const r = classifyAndCost(edge, ec, rates)
      return { method: r.method, cost: r.costIdr, blocked: r.blocked }
    })

    this.costGraph = buildRoutingGraph(road, (_e, i) =>
      this.edgeClass[i].blocked ? HARD_BLOCK_COST : this.edgeClass[i].cost,
    )
    this.lengthGraph = buildRoutingGraph(road, (edge, i) =>
      this.edgeClass[i].blocked ? HARD_BLOCK_COST : edge.lengthM,
    )
  }

  get stats() {
    const blocked = this.edgeClass.filter((c) => c.blocked).length
    return {
      nodes: this.road.nodes.length,
      edges: this.road.edges.length,
      blockedEdges: blocked,
      costLinks: this.costGraph.addedLinks,
    }
  }

  /** Snap titik ke node jalan terdekat. */
  snap(lat: number, lng: number) {
    return this.nodeIndex.nearest(lat, lng)
  }

  private emptyPath(
    aLat: number,
    aLng: number,
    bLat: number,
    bLng: number,
    noValidPath: boolean,
  ): RoutedPath {
    return {
      geometry: { type: 'LineString', coordinates: [[aLng, aLat], [bLng, bLat]] },
      lengthM: haversineM(aLat, aLng, bLat, bLng),
      totalCostIdr: 0,
      methodBreakdown: emptyBreakdown(),
      detourRatio: 1,
      flags: { reroutedAroundConstraint: false, noValidPath },
    }
  }

  /**
   * Rute akses baru (cost-weighted, sadar metode + constraint). Menambah stub
   * last-mile A->snap dan snap->B sebagai aerial agar panjang jujur.
   */
  routeAccess(aLat: number, aLng: number, bLat: number, bLng: number): RoutedPath {
    const snapA = this.snap(aLat, aLng)
    const snapB = this.snap(bLat, bLng)
    const straight = haversineM(aLat, aLng, bLat, bLng)
    const stub = snapA.distM + snapB.distM

    const breakdown = emptyBreakdown()
    let cost = 0
    let routedLen = 0
    let coords: [number, number][] = []

    if (snapA.node.id !== snapB.node.id) {
      const raw = routePath(this.costGraph, snapA.node.id, snapB.node.id, ACCESS_RATE_MIN_PER_M)
      if (!raw.found) return this.emptyPath(aLat, aLng, bLat, bLng, true)
      for (const oe of raw.edges) {
        const cls = this.edgeClass[oe.edgeIndex]
        addMethodMeters(breakdown, cls.method, oe.edge.lengthM)
        cost += cls.cost
      }
      routedLen = raw.lengthM
      coords = raw.coords
    }

    // stub last-mile sebagai aerial
    addMethodMeters(breakdown, 'aerial', stub)
    cost += stub * this.rates.aerial

    const full: [number, number][] = []
    dedupePush(full, [aLng, aLat])
    for (const c of coords) dedupePush(full, c)
    dedupePush(full, [bLng, bLat])

    const lengthM = routedLen + stub
    const detourRatio = straight > 1 ? lengthM / straight : 1
    const reroutedAroundConstraint = this.constraints.lineHitsHard([
      [aLng, aLat],
      [bLng, bLat],
    ])

    return {
      geometry: { type: 'LineString', coordinates: full },
      lengthM,
      totalCostIdr: cost,
      methodBreakdown: breakdown,
      detourRatio,
      flags: { reroutedAroundConstraint, noValidPath: false },
    }
  }

  /**
   * Estimasi naive desk survey lama: rute jalan terpendek A->A' (menghormati
   * hard-block untuk feasibility) dikali tarif flat. Tanpa rincian metode.
   */
  routeNaive(aLat: number, aLng: number, bLat: number, bLng: number): RoutedPath {
    const snapA = this.snap(aLat, aLng)
    const snapB = this.snap(bLat, bLng)
    const straight = haversineM(aLat, aLng, bLat, bLng)
    const stub = snapA.distM + snapB.distM

    let routedLen = 0
    let coords: [number, number][] = []
    if (snapA.node.id !== snapB.node.id) {
      const raw = routePath(this.lengthGraph, snapA.node.id, snapB.node.id, 1)
      if (!raw.found) return this.emptyPath(aLat, aLng, bLat, bLng, true)
      routedLen = raw.lengthM
      coords = raw.coords
    }

    const full: [number, number][] = []
    dedupePush(full, [aLng, aLat])
    for (const c of coords) dedupePush(full, c)
    dedupePush(full, [bLng, bLat])

    const lengthM = routedLen + stub
    const detourRatio = straight > 1 ? lengthM / straight : 1
    const breakdown: MethodBreakdown = emptyBreakdown()

    return {
      geometry: { type: 'LineString', coordinates: full },
      lengthM,
      totalCostIdr: lengthM * NAIVE_FLAT_PER_M,
      methodBreakdown: breakdown,
      detourRatio,
      flags: {
        reroutedAroundConstraint: this.constraints.lineHitsHard([
          [aLng, aLat],
          [bLng, bLat],
        ]),
        noValidPath: false,
      },
    }
  }
}
