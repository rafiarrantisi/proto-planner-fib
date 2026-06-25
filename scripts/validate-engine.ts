import { promises as fs } from 'node:fs'
import path from 'node:path'
import { ConstraintIndex } from '../src/analysis/constraints'
import { RoadRouter } from '../src/analysis/routing'
import { DeskSurveyEngine } from '../src/analysis/pipeline'
import { DEMO_POINT_A, DEMO_POINT_APRIME } from '../src/config/area'
import type { RoadGraphData, ConstraintData, BackboneData, RoutedPath } from '../src/types/domain'

// Validasi engine pada DATA NYATA (road graph 35k edge + constraint OSM).
// Mengukur waktu build + route, dan memverifikasi output masuk akal.

const idr = (v: number) => 'Rp ' + Math.round(v).toLocaleString('id-ID')
const km = (m: number) => (m / 1000).toFixed(2) + ' km'

function report(label: string, p: RoutedPath) {
  console.log(`\n${label}`)
  console.log(`  length        : ${km(p.lengthM)}`)
  console.log(`  totalCost     : ${idr(p.totalCostIdr)}`)
  console.log(
    `  breakdown     : aerial ${km(p.methodBreakdown.aerialM)}, underground ${km(
      p.methodBreakdown.undergroundM,
    )}, boring ${km(p.methodBreakdown.boringM)}`,
  )
  console.log(`  detourRatio   : ${p.detourRatio.toFixed(2)}`)
  console.log(`  flags         : reroute=${p.flags.reroutedAroundConstraint} noValidPath=${p.flags.noValidPath}`)
}

async function main() {
  const road = JSON.parse(
    await fs.readFile(path.resolve('public/data/road-graph.json'), 'utf8'),
  ) as RoadGraphData
  const cons = JSON.parse(
    await fs.readFile(path.resolve('public/data/constraints.json'), 'utf8'),
  ) as ConstraintData

  console.time('build ConstraintIndex')
  const ci = new ConstraintIndex(cons.polygons)
  console.timeEnd('build ConstraintIndex')

  console.time('build RoadRouter (classify 35k edges + 2 graphs)')
  const router = new RoadRouter(road, ci)
  console.timeEnd('build RoadRouter (classify 35k edges + 2 graphs)')
  console.log('  stats:', router.stats)

  console.time('routeAccess A->A’')
  const access = router.routeAccess(
    DEMO_POINT_A.lat,
    DEMO_POINT_A.lng,
    DEMO_POINT_APRIME.lat,
    DEMO_POINT_APRIME.lng,
  )
  console.timeEnd('routeAccess A->A’')
  report('Akses A (Cilandak) -> A’ (Bintaro) [cost-weighted]', access)

  const naive = router.routeNaive(
    DEMO_POINT_A.lat,
    DEMO_POINT_A.lng,
    DEMO_POINT_APRIME.lat,
    DEMO_POINT_APRIME.lng,
  )
  report('Naive A -> A’ [length * flat]', naive)

  // Rute yang melintasi zona terbatas hard (Pondok Pinang ~106.773,-6.2785)
  const through = router.routeAccess(-6.286, 106.768, -6.271, 106.78)
  report('Rute dekat zona terbatas (uji reroute)', through)

  // --- Full per-order via DeskSurveyEngine (M4) ---
  const backbone = JSON.parse(
    await fs.readFile(path.resolve('public/data/backbone.json'), 'utf8'),
  ) as BackboneData
  console.time('build DeskSurveyEngine')
  const engine = new DeskSurveyEngine({ road, constraints: cons, backbone })
  console.timeEnd('build DeskSurveyEngine')

  console.time('runPerOrder')
  const result = engine.runPerOrder({
    a: { lat: DEMO_POINT_A.lat, lng: DEMO_POINT_A.lng },
    aprime: { lat: DEMO_POINT_APRIME.lat, lng: DEMO_POINT_APRIME.lng },
    siteTypeFilter: null,
    radiusKm: 4,
    limit: 4,
  })
  console.timeEnd('runPerOrder')

  console.log('\n=== PER-ORDER A (Cilandak) -> A’ (Bintaro) ===')
  console.log(`cheapest != nearest (source): ${result.cheapestIsNotNearestSource}`)
  console.log(`cheapest != nearest (dest)  : ${result.cheapestIsNotNearestDest}`)
  console.log('\nSource candidates (urut biaya E2E):')
  for (const c of [...result.sourceCandidates].sort((a, b) => a.e2eCostIdr - b.e2eCostIdr)) {
    console.log(
      `  ${c.node.id} ${c.node.siteType.padEnd(8)} air=${(c.airDistanceM / 1000).toFixed(2)}km ` +
        `route=${(c.routeDistanceM / 1000).toFixed(2)}km E2E=${idr(c.e2eCostIdr)} cap=${c.capacityStatus}` +
        `${c.isNearest ? ' [TERDEKAT]' : ''}${c.isCheapest ? ' [TERMURAH]' : ''}`,
    )
  }
  if (result.winner) {
    console.log(`\nPemenang: ${result.winner.sourceId} -> ${result.winner.destId} cap=${result.winner.capacityStatus}`)
  }
  console.log('\nEstimasi:')
  console.log(`  naive (A->A' flat)   : ${idr(result.estimate.naive.totalCostIdr)}`)
  console.log(`  tersegmentasi total  : ${idr(result.estimate.segmentedTotalIdr)}`)
  console.log(`    akses baru         : ${idr(result.estimate.segmentedAccessIdr)}`)
  console.log(`    backbone reuse     : ${idr(result.estimate.segmentedBackboneIdr)}`)
  console.log(`  penghematan          : ${idr(result.estimate.savingIdr)} (${result.estimate.savingPct.toFixed(1)}%)`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
