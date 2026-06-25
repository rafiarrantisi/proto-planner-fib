import { promises as fs } from 'node:fs'
import path from 'node:path'
import { DeskSurveyEngine } from '../src/analysis/pipeline'
import { ANCHORS, STUDY_BBOX } from '../src/config/area'
import type { RoadGraphData, ConstraintData, BackboneData, LatLng } from '../src/types/domain'

// Cari pasangan A/A' yang menampilkan "kandidat termurah BUKAN yang terdekat",
// untuk dipakai pada skrip demo.

const idr = (v: number) => 'Rp ' + Math.round(v / 1e6) + ' jt'

async function main() {
  const road = JSON.parse(await fs.readFile(path.resolve('public/data/road-graph.json'), 'utf8')) as RoadGraphData
  const cons = JSON.parse(await fs.readFile(path.resolve('public/data/constraints.json'), 'utf8')) as ConstraintData
  const backbone = JSON.parse(await fs.readFile(path.resolve('public/data/backbone.json'), 'utf8')) as BackboneData
  const engine = new DeskSurveyEngine({ road, constraints: cons, backbone })

  const [w, s, e, n] = STUDY_BBOX
  const grid: LatLng[] = []
  for (let gi = 1; gi <= 5; gi++) {
    for (let gj = 1; gj <= 5; gj++) {
      grid.push({ lat: s + ((n - s) * gi) / 6, lng: w + ((e - w) * gj) / 6 })
    }
  }
  const dests = ANCHORS.filter((a) => ['bintaro', 'pasar_minggu', 'kebayoran_lama'].includes(a.key))

  const hits: Array<{ a: LatLng; ap: LatLng; apLabel: string; gap: number; nearest: string; cheapest: string }> = []
  for (const a of grid) {
    for (const d of dests) {
      const res = engine.runPerOrder({
        a,
        aprime: { lat: d.lat, lng: d.lng },
        siteTypeFilter: null,
        radiusKm: 4,
        limit: 4,
      })
      if (res.cheapestIsNotNearestSource) {
        const near = res.sourceCandidates.find((c) => c.isNearest)
        const cheap = res.sourceCandidates.find((c) => c.isCheapest)
        if (near && cheap && Number.isFinite(cheap.e2eCostIdr) && Number.isFinite(near.e2eCostIdr)) {
          hits.push({
            a,
            ap: { lat: d.lat, lng: d.lng },
            apLabel: d.label,
            gap: near.e2eCostIdr - cheap.e2eCostIdr,
            nearest: `${near.node.name} (air ${(near.airDistanceM / 1000).toFixed(2)}km, ${idr(near.e2eCostIdr)})`,
            cheapest: `${cheap.node.name} (air ${(cheap.airDistanceM / 1000).toFixed(2)}km, ${idr(cheap.e2eCostIdr)})`,
          })
        }
      }
    }
  }
  hits.sort((x, y) => y.gap - x.gap)
  console.log(`Ditemukan ${hits.length} pasangan cheapest != nearest. Top 6 (gap terbesar):\n`)
  for (const h of hits.slice(0, 6)) {
    console.log(`A=(${h.a.lat.toFixed(4)}, ${h.a.lng.toFixed(4)}) -> A'=${h.apLabel} (${h.ap.lat.toFixed(4)}, ${h.ap.lng.toFixed(4)})`)
    console.log(`   gap ${idr(h.gap)} | terdekat: ${h.nearest} | termurah: ${h.cheapest}\n`)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
