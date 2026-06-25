import { promises as fs } from 'node:fs'
import path from 'node:path'
import * as turf from '@turf/turf'
import type { Feature, Polygon, MultiPolygon, Position } from 'geojson'
import { overpass } from './lib/overpass'
import { STUDY_BBOX } from '../src/config/area'
import type {
  ConstraintData,
  ConstraintPolygon,
  ConstraintCategory,
  Severity,
} from '../src/types/domain'

// =============================================================================
// gen:constraints — constraint polygons.
//   Nyata (OSM): sungai+sempadan, rel+ROW, jalan tol/motorway buffer (soft).
//   Aproksimasi: zona terbatas indikatif (hard), untuk demonstrasi reroute.
// Tiap kategori dibuffer SEKALI dari satu MultiLineString agar buffer yang
// bertumpang tindih melebur, menjaga jumlah polygon tetap kecil.
// Output: public/data/constraints.json (ConstraintData).
// =============================================================================

const OUT_FILE = path.resolve('public/data/constraints.json')

interface CategorySpec {
  category: Extract<ConstraintCategory, 'river' | 'rail_row' | 'toll_row'>
  bufferKm: number
  severity: Severity
  methodForce: 'underground' | 'boring' | null
  costMultiplier: number
}

const SPECS: Record<string, CategorySpec> = {
  river: { category: 'river', bufferKm: 0.012, severity: 'soft', methodForce: 'boring', costMultiplier: 1.0 },
  rail_row: { category: 'rail_row', bufferKm: 0.018, severity: 'soft', methodForce: 'boring', costMultiplier: 1.2 },
  toll_row: { category: 'toll_row', bufferKm: 0.022, severity: 'soft', methodForce: 'underground', costMultiplier: 1.3 },
}

const r6 = (v: number): number => Math.round(v * 1e6) / 1e6
const roundRing = (ring: Position[]): [number, number][] =>
  ring.map((c) => [r6(c[0]), r6(c[1])])

function toPolygons(buffered: Feature<Polygon | MultiPolygon> | undefined): Polygon[] {
  if (!buffered || !buffered.geometry) return []
  const g = buffered.geometry
  if (g.type === 'Polygon') return [g]
  return g.coordinates.map((coords) => ({ type: 'Polygon', coordinates: coords }))
}

async function main() {
  const [w, s, e, n] = STUDY_BBOX
  const query = `[out:json][timeout:120];
(
  way["waterway"~"^(river|canal)$"](${s},${w},${n},${e});
  way["railway"="rail"](${s},${w},${n},${e});
  way["highway"~"^(motorway|trunk|motorway_link|trunk_link)$"](${s},${w},${n},${e});
);
out geom tags;`

  console.log('[constraints] Query Overpass…')
  const res = await overpass(query)

  const specKey = (tags: Record<string, string>): keyof typeof SPECS | null => {
    if (tags.waterway) return 'river'
    if (tags.railway === 'rail') return 'rail_row'
    if (tags.highway) return 'toll_row'
    return null
  }

  // Potong garis panjang menjadi window kecil sebelum buffer, sehingga setiap
  // polygon hasilnya kecil: bbox ketat (Flatbush selektif) dan sedikit vertex
  // (uji intersect presisi murah). Penting untuk kecepatan klasifikasi edge.
  const CHUNK = 12
  const chunkLine = (coords: Position[]): Position[][] => {
    if (coords.length <= CHUNK) return [coords]
    const out: Position[][] = []
    for (let i = 0; i < coords.length - 1; i += CHUNK - 1) {
      const slice = coords.slice(i, i + CHUNK)
      if (slice.length >= 2) out.push(slice)
    }
    return out
  }

  const polygons: ConstraintPolygon[] = []
  const perCat = new Map<string, number>()
  let realCount = 0
  let idx = 0

  for (const el of res.elements) {
    if (el.type !== 'way' || !el.geometry || !el.tags) continue
    const key = specKey(el.tags)
    if (!key || el.geometry.length < 2) continue
    const spec = SPECS[key]
    const coords: Position[] = el.geometry.map((p) => [p.lon, p.lat])
    const simplified = turf.simplify(turf.lineString(coords), {
      tolerance: 0.0002,
      highQuality: false,
    })
    for (const chunk of chunkLine(simplified.geometry.coordinates)) {
      let buffered: Feature<Polygon | MultiPolygon> | undefined
      try {
        buffered = turf.buffer(turf.lineString(chunk), spec.bufferKm) as
          | Feature<Polygon | MultiPolygon>
          | undefined
      } catch {
        buffered = undefined
      }
      for (const poly of toPolygons(buffered)) {
        polygons.push({
          id: `c-${spec.category}-${idx++}`,
          category: spec.category,
          severity: spec.severity,
          methodForce: spec.methodForce,
          costMultiplier: spec.costMultiplier,
          provenance: 'real_osm',
          geometry: { type: 'Polygon', coordinates: poly.coordinates.map(roundRing) },
        })
        realCount++
        perCat.set(key, (perCat.get(key) ?? 0) + 1)
      }
    }
  }
  for (const [k, v] of perCat) console.log(`[constraints] ${k}: ${v} polygon`)

  // --- Zona terbatas APROKSIMASI (hard) untuk demonstrasi reroute/noValidPath ---
  const restrictedCenters: Array<{ c: [number, number]; rKm: number }> = [
    { c: [106.773, -6.2785], rKm: 0.34 },
    { c: [106.787, -6.262], rKm: 0.28 },
  ]
  let approxCount = 0
  for (const z of restrictedCenters) {
    const circle = turf.circle(z.c, z.rKm, { steps: 24, units: 'kilometers' }) as Feature<Polygon>
    polygons.push({
      id: `c-restricted-${approxCount++}`,
      category: 'restricted',
      severity: 'hard',
      methodForce: null,
      costMultiplier: 1,
      provenance: 'approximated',
      geometry: { type: 'Polygon', coordinates: circle.geometry.coordinates.map(roundRing) },
    })
  }

  const data: ConstraintData = {
    polygons,
    meta: {
      generatedAt: new Date().toISOString().slice(0, 10),
      realCount,
      approximatedCount: approxCount,
    },
  }

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true })
  await fs.writeFile(OUT_FILE, JSON.stringify(data))
  console.log(
    `[constraints] Selesai: ${polygons.length} polygon (${realCount} nyata OSM, ${approxCount} aproksimasi hard). ` +
      `-> ${path.relative(process.cwd(), OUT_FILE)}`,
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
