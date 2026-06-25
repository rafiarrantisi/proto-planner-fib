import { ConstraintIndex } from './constraints'
import { RoadRouter } from './routing'
import { BackboneRouter, findCandidates, selectBest, portStatus, worseStatus } from './node-selection'
import { runClustering } from './clustering'
import { emptyBreakdown } from './cost-model'
import type {
  RoadGraphData,
  ConstraintData,
  BackboneData,
  BackboneNode,
  BatchInput,
  BatchResult,
  DeskSurveyResult,
  EstimateComparison,
  LatLng,
  PairEvaluation,
  RoutedPath,
  SiteType,
} from '../types/domain'

// =============================================================================
// Orkestrasi alur per-order: cari kandidat (dua tabel), evaluasi pasangan,
// rank berdasarkan biaya E2E, hasilkan dua estimasi (naive vs tersegmentasi).
// Engine dibangun sekali (mahal: klasifikasi 35k edge), lalu dipakai ulang.
// =============================================================================

export interface PerOrderInput {
  a: LatLng
  aprime: LatLng | null
  siteTypeFilter: SiteType[] | null
  radiusKm: number
  limit: number
}

export interface EngineData {
  road: RoadGraphData
  constraints: ConstraintData
  backbone: BackboneData
}

const emptyPath = (): RoutedPath => ({
  geometry: { type: 'LineString', coordinates: [] },
  lengthM: 0,
  totalCostIdr: 0,
  methodBreakdown: emptyBreakdown(),
  detourRatio: 1,
  flags: { reroutedAroundConstraint: false, noValidPath: false },
})

export class DeskSurveyEngine {
  readonly roadRouter: RoadRouter
  readonly backboneRouter: BackboneRouter
  readonly nodes: ReadonlyArray<BackboneNode>

  constructor(data: EngineData) {
    const ci = new ConstraintIndex(data.constraints.polygons)
    this.roadRouter = new RoadRouter(data.road, ci)
    this.backboneRouter = new BackboneRouter(data.backbone)
    this.nodes = data.backbone.nodes
  }

  get stats() {
    return { ...this.roadRouter.stats, backboneNodes: this.nodes.length }
  }

  runPerOrder(input: PerOrderInput): DeskSurveyResult {
    const hasDest = input.aprime != null
    const filter = input.siteTypeFilter
    const source = findCandidates(
      this.roadRouter,
      input.a,
      this.nodes,
      filter,
      input.radiusKm,
      input.limit,
    )
    const dest = hasDest
      ? findCandidates(
          this.roadRouter,
          input.aprime as LatLng,
          this.nodes,
          filter,
          input.radiusKm,
          input.limit,
        )
      : []

    const sel = selectBest(source, dest, this.backboneRouter, hasDest)

    // Estimasi naive: rute langsung A->A' (atau A->node terdekat) x tarif flat.
    let naive: RoutedPath
    if (hasDest) {
      const ap = input.aprime as LatLng
      naive = this.roadRouter.routeNaive(input.a.lat, input.a.lng, ap.lat, ap.lng)
    } else if (source.length > 0) {
      const nn = source[0].node
      naive = this.roadRouter.routeNaive(input.a.lat, input.a.lng, nn.lat, nn.lng)
    } else {
      naive = emptyPath()
    }

    const segmentedTotalIdr = sel.winner ? sel.winner.totalCostIdr : Infinity
    const segmentedAccessIdr = sel.winner
      ? sel.winner.accessSource.totalCostIdr + sel.winner.accessDest.totalCostIdr
      : 0
    const segmentedBackboneIdr = sel.winner ? sel.winner.backbone.reuseCostIdr : 0
    const segmentedBreakdown = sel.winner ? sel.winner.methodBreakdown : emptyBreakdown()
    const savingIdr =
      Number.isFinite(segmentedTotalIdr) && naive.totalCostIdr > 0
        ? naive.totalCostIdr - segmentedTotalIdr
        : 0
    const savingPct = naive.totalCostIdr > 0 ? (savingIdr / naive.totalCostIdr) * 100 : 0

    const estimate: EstimateComparison = {
      naive,
      segmentedTotalIdr,
      segmentedAccessIdr,
      segmentedBackboneIdr,
      segmentedBreakdown,
      savingIdr,
      savingPct,
    }

    return {
      sourceCandidates: sel.sourceCandidates,
      destCandidates: sel.destCandidates,
      winner: sel.winner,
      estimate,
      cheapestIsNotNearestSource: sel.cheapestIsNotNearestSource,
      cheapestIsNotNearestDest: sel.cheapestIsNotNearestDest,
      hasDestination: hasDest,
    }
  }

  runBatch(input: BatchInput): BatchResult {
    return runClustering(this.roadRouter, this.backboneRouter, this.nodes, input.points)
  }

  /**
   * Evaluasi satu pasangan spesifik (untuk interaktivitas UI saat pengguna
   * memilih baris kandidat tertentu). Murah: dua rute akses + satu rute backbone.
   */
  evaluatePair(
    a: LatLng,
    siId: string,
    aprime: LatLng | null,
    djId: string | null,
  ): PairEvaluation | null {
    const si = this.backboneRouter.getNode(siId)
    if (!si) return null
    const accessSource = this.roadRouter.routeAccess(a.lat, a.lng, si.lat, si.lng)

    if (!aprime || !djId) {
      return {
        sourceId: siId,
        destId: '',
        accessSource,
        backbone: {
          found: true,
          geometry: { type: 'LineString', coordinates: [] },
          lengthM: 0,
          reuseCostIdr: 0,
          segmentIds: [],
          minSpareStrands: Infinity,
          capacityStatus: 'ok',
        },
        accessDest: emptyPath(),
        totalCostIdr: accessSource.totalCostIdr,
        methodBreakdown: accessSource.methodBreakdown,
        capacityStatus: portStatus(si),
        flags: accessSource.flags,
      }
    }

    const dj = this.backboneRouter.getNode(djId)
    if (!dj) return null
    const accessDest = this.roadRouter.routeAccess(aprime.lat, aprime.lng, dj.lat, dj.lng)
    const backbone = this.backboneRouter.route(siId, djId)
    const totalCostIdr =
      accessSource.totalCostIdr + backbone.reuseCostIdr + accessDest.totalCostIdr
    const methodBreakdown = {
      aerialM: accessSource.methodBreakdown.aerialM + accessDest.methodBreakdown.aerialM,
      undergroundM:
        accessSource.methodBreakdown.undergroundM + accessDest.methodBreakdown.undergroundM,
      boringM: accessSource.methodBreakdown.boringM + accessDest.methodBreakdown.boringM,
    }
    return {
      sourceId: siId,
      destId: djId,
      accessSource,
      backbone,
      accessDest,
      totalCostIdr,
      methodBreakdown,
      capacityStatus: worseStatus(
        worseStatus(portStatus(si), portStatus(dj)),
        backbone.capacityStatus,
      ),
      flags: {
        reroutedAroundConstraint:
          accessSource.flags.reroutedAroundConstraint ||
          accessDest.flags.reroutedAroundConstraint,
        noValidPath:
          accessSource.flags.noValidPath || accessDest.flags.noValidPath || !backbone.found,
      },
    }
  }
}
