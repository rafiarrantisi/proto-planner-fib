import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ConstraintIndex, NO_CONSTRAINT } from './constraints'
import type { ConstraintPolygon, RoadEdge, Severity } from '../types/domain'

function square(
  id: string,
  cx: number,
  cy: number,
  half: number,
  opts: {
    category: string
    severity: Severity
    methodForce: 'underground' | 'boring' | null
    costMultiplier: number
  },
): ConstraintPolygon {
  return {
    id,
    category: opts.category,
    severity: opts.severity,
    methodForce: opts.methodForce,
    costMultiplier: opts.costMultiplier,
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

const edge = (geom: [number, number][]): RoadEdge => ({
  a: 0,
  b: 1,
  lengthM: 100,
  highway: 'residential',
  geom,
})

// Hard zone di x=1; dua soft (river+toll) di x=2; satu soft overlap hard di x=1.
const polygons: ConstraintPolygon[] = [
  square('hard-1', 1, 0, 0.0006, { category: 'restricted', severity: 'hard', methodForce: null, costMultiplier: 1 }),
  square('soft-on-hard', 1, 0, 0.0006, { category: 'toll_row', severity: 'soft', methodForce: 'underground', costMultiplier: 2 }),
  square('river-2', 2, 0, 0.0006, { category: 'river', severity: 'soft', methodForce: 'boring', costMultiplier: 1.5 }),
  square('toll-2', 2, 0, 0.0006, { category: 'toll_row', severity: 'soft', methodForce: 'underground', costMultiplier: 1.3 }),
]

const index = new ConstraintIndex(polygons)

test('edge melewati hard-block ditandai blocked (hard mengalahkan soft)', () => {
  const r = index.classifyEdge(edge([[1, -0.002], [1, 0.002]]))
  assert.equal(r.blocked, true)
})

test('edge melewati soft mengembalikan methodForce terketat + multiplier tertinggi', () => {
  const r = index.classifyEdge(edge([[2, -0.002], [2, 0.002]]))
  assert.equal(r.blocked, false)
  assert.equal(r.methodForce, 'boring') // boring lebih ketat dari underground
  assert.equal(r.costMultiplier, 1.5) // ambil tertinggi (1.5 vs 1.3)
  assert.ok(r.categories.includes('river'))
  assert.ok(r.categories.includes('toll_row'))
})

test('edge jauh dari constraint -> NO_CONSTRAINT', () => {
  const r = index.classifyEdge(edge([[5, 5], [5.001, 5]]))
  assert.deepEqual(r, NO_CONSTRAINT)
})

test('lineHitsHard true di atas hard zone, false di tempat jauh', () => {
  assert.equal(index.lineHitsHard([[1, -0.002], [1, 0.002]]), true)
  assert.equal(index.lineHitsHard([[5, 5], [6, 6]]), false)
})

test('ConstraintIndex kosong tidak pernah memblok', () => {
  const empty = new ConstraintIndex([])
  assert.deepEqual(empty.classifyEdge(edge([[1, -0.002], [1, 0.002]])), NO_CONSTRAINT)
  assert.equal(empty.lineHitsHard([[1, -0.002], [1, 0.002]]), false)
})
