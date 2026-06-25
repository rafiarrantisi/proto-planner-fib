import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RoadRouter } from './routing'
import { ConstraintIndex } from './constraints'
import { haversineM } from './geo'
import type {
  RoadGraphData,
  RoadNode,
  RoadEdge,
  ConstraintPolygon,
  Severity,
} from '../types/domain'

/** Bangun RoadGraphData kecil dari node [lng,lat] dan edge [a,b,highway]. */
function mkRoad(
  nodes: [number, number][],
  edges: [number, number, string][],
): RoadGraphData {
  const rn: RoadNode[] = nodes.map(([lng, lat], id) => ({ id, lat, lng }))
  const re: RoadEdge[] = edges.map(([a, b, highway]) => {
    const na = rn[a]
    const nb = rn[b]
    return {
      a,
      b,
      lengthM: haversineM(na.lat, na.lng, nb.lat, nb.lng),
      highway,
      geom: [
        [na.lng, na.lat],
        [nb.lng, nb.lat],
      ],
    }
  })
  const lngs = nodes.map((n) => n[0])
  const lats = nodes.map((n) => n[1])
  return {
    bbox: [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)],
    nodes: rn,
    edges: re,
    meta: { generatedAt: '', source: 'test', nodeCount: rn.length, edgeCount: re.length, compressedNodes: 0 },
  }
}

function hardSquare(cx: number, cy: number, half: number): ConstraintPolygon {
  return mkSquare('h', cx, cy, half, 'hard', 'restricted', null, 1)
}
function mkSquare(
  id: string,
  cx: number,
  cy: number,
  half: number,
  severity: Severity,
  category: string,
  methodForce: 'underground' | 'boring' | null,
  costMultiplier: number,
): ConstraintPolygon {
  return {
    id,
    category,
    severity,
    methodForce,
    costMultiplier,
    provenance: 'approximated',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [cx - half, cy - half],
          [cx + half, cy - half],
          [cx + half, cy + half],
          [cx - half, cy + half],
          [cx - half, cy - half],
        ],
      ],
    },
  }
}

test('A* memilih jalur BIAYA-minimum, bukan jalur terpendek', () => {
  // A-B langsung lewat trunk (underground, mahal); A-C-D-B lewat residential
  // (aerial, murah) tetapi lebih panjang. Min-cost harus pilih jalur panjang murah.
  const road = mkRoad(
    [
      [106.8, -6.3], // 0 A
      [106.804, -6.3], // 1 B
      [106.801, -6.302], // 2 C
      [106.803, -6.302], // 3 D
    ],
    [
      [0, 1, 'trunk'],
      [0, 2, 'residential'],
      [2, 3, 'residential'],
      [3, 1, 'residential'],
    ],
  )
  const router = new RoadRouter(road, new ConstraintIndex([]))
  const path = router.routeAccess(-6.3, 106.8, -6.3, 106.804)

  assert.equal(path.flags.noValidPath, false)
  // jalur murah seluruhnya aerial (residential)
  assert.equal(path.methodBreakdown.undergroundM, 0, 'tidak boleh memakai edge trunk underground')
  assert.ok(path.methodBreakdown.aerialM > 600, 'mengambil jalur panjang aerial')
  // jalur langsung (trunk ~442 m) ~152 jt; jalur murah (~717 m aerial) ~108 jt
  assert.ok(path.totalCostIdr < 120_000_000, 'biaya jalur terpilih lebih murah dari jalur langsung')
})

test('rute memutar menghindari hard-block (bukan menembus)', () => {
  const road = mkRoad(
    [
      [106.8, -6.3], // 0 A
      [106.806, -6.3], // 1 B
      [106.803, -6.3], // 2 M (di garis lurus)
      [106.803, -6.305], // 3 N (detour selatan)
    ],
    [
      [0, 2, 'residential'],
      [2, 1, 'residential'],
      [0, 3, 'residential'],
      [3, 1, 'residential'],
    ],
  )
  const constraints = new ConstraintIndex([hardSquare(106.803, -6.3, 0.0008)])
  const router = new RoadRouter(road, constraints)
  const path = router.routeAccess(-6.3, 106.8, -6.3, 106.806)

  assert.equal(path.flags.noValidPath, false, 'jalur memutar harus ditemukan')
  assert.equal(path.flags.reroutedAroundConstraint, true, 'garis lurus menembus hard zone')
  // detour A-N-B jauh lebih panjang dari A-M-B langsung (~664 m)
  assert.ok(path.lengthM > 900, `panjang memutar harus > 900 m, dapat ${path.lengthM.toFixed(0)}`)
})

test('noValidPath true bila tujuan terkurung hard-block total', () => {
  const road = mkRoad(
    [
      [106.8, -6.3], // 0 A
      [106.803, -6.3], // 1 M
      [106.806, -6.3], // 2 B
    ],
    [
      [0, 1, 'residential'],
      [1, 2, 'residential'],
    ],
  )
  // hard square besar menutup seluruh koridor A-M-B
  const constraints = new ConstraintIndex([hardSquare(106.803, -6.3, 0.005)])
  const router = new RoadRouter(road, constraints)
  const path = router.routeAccess(-6.3, 106.8, -6.3, 106.806)

  assert.equal(path.flags.noValidPath, true)
})

test('edge soft-penalty menaikkan biaya dibanding tanpa constraint', () => {
  const road = mkRoad(
    [
      [106.8, -6.3],
      [106.804, -6.3],
    ],
    [[0, 1, 'residential']],
  )
  const baseline = new RoadRouter(road, new ConstraintIndex([])).routeAccess(
    -6.3, 106.8, -6.3, 106.804,
  )
  // soft river memaksa boring + multiplier 1.5 pada satu-satunya edge
  const softPoly = mkSquare('s', 106.802, -6.3, 0.01, 'soft', 'river', 'boring', 1.5)
  const penalised = new RoadRouter(road, new ConstraintIndex([softPoly])).routeAccess(
    -6.3, 106.8, -6.3, 106.804,
  )
  assert.ok(
    penalised.totalCostIdr > baseline.totalCostIdr,
    'soft-penalty (boring + 1.5x) harus lebih mahal dari aerial polos',
  )
  assert.ok(penalised.methodBreakdown.boringM > 0, 'edge dipaksa boring')
})
