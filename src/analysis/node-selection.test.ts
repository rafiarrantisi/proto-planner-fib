import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BackboneRouter, selectBest, portStatus, type SideCandidate } from './node-selection'
import type {
  BackboneData,
  BackboneNode,
  RoutedPath,
  SiteType,
  MethodBreakdown,
} from '../types/domain'

const bd = (aerialM: number): MethodBreakdown => ({ aerialM, undergroundM: 0, boringM: 0 })

const mockPath = (cost: number): RoutedPath => ({
  geometry: { type: 'LineString', coordinates: [] },
  lengthM: cost / 150_000,
  totalCostIdr: cost,
  methodBreakdown: bd(cost / 150_000),
  detourRatio: 1,
  flags: { reroutedAroundConstraint: false, noValidPath: false },
})

const node = (
  id: string,
  siteType: SiteType,
  lat: number,
  lng: number,
  total = 576,
  used = 100,
): BackboneNode => ({
  id,
  name: id,
  siteType,
  lat,
  lng,
  portCapacityTotal: total,
  portCapacityUsed: used,
})

const A1 = node('A1', 'FO_HUB', -6.3, 106.8)
const A2 = node('A2', 'FO_HUB', -6.3, 106.81)
const Z1 = node('Z1', 'FO_HUB', -6.3, 106.85)

const backboneData: BackboneData = {
  nodes: [A1, A2, Z1],
  segments: [
    {
      id: 'seg-a1z1',
      fromNodeId: 'A1',
      toNodeId: 'Z1',
      geometry: { type: 'LineString', coordinates: [[106.8, -6.3], [106.85, -6.3]] },
      lengthM: 5000,
      strandsTotal: 96,
      strandsUsed: 10, // banyak spare -> ok
      installMethod: 'underground',
    },
    {
      id: 'seg-a2z1',
      fromNodeId: 'A2',
      toNodeId: 'Z1',
      geometry: { type: 'LineString', coordinates: [[106.81, -6.3], [106.85, -6.3]] },
      lengthM: 4000,
      strandsTotal: 96,
      strandsUsed: 96, // PENUH -> none
      installMethod: 'underground',
    },
  ],
  meta: { generatedAt: '', seed: 'test', nodeCount: 3, segmentCount: 2 },
}

const router = new BackboneRouter(backboneData)

// A1 terdekat (air 100 m) tapi akses mahal; A2 lebih jauh (air 300 m) tapi murah.
const source: SideCandidate[] = [
  { node: A1, airDistanceM: 100, access: mockPath(500_000_000) },
  { node: A2, airDistanceM: 300, access: mockPath(100_000_000) },
]
const dest: SideCandidate[] = [{ node: Z1, airDistanceM: 50, access: mockPath(50_000_000) }]

test('rank E2E: kandidat termurah BUKAN yang terdekat', () => {
  const sel = selectBest(source, dest, router, true)
  // (A1,Z1)=500+200+50=750jt ; (A2,Z1)=100+160+50=310jt
  assert.equal(sel.cheapestIsNotNearestSource, true)
  assert.ok(sel.winner)
  assert.equal(sel.winner?.sourceId, 'A2', 'pemenang biaya adalah A2 (lebih jauh, lebih murah)')
  assert.equal(sel.winner?.destId, 'Z1')

  const s1 = sel.sourceCandidates.find((c) => c.node.id === 'A1')
  const s2 = sel.sourceCandidates.find((c) => c.node.id === 'A2')
  assert.equal(s1?.isNearest, true)
  assert.equal(s2?.isCheapest, true)
  assert.ok((s2?.e2eCostIdr ?? Infinity) < (s1?.e2eCostIdr ?? 0))
})

test('validasi kapasitas: segment penuh menandai winner capacityStatus none', () => {
  const sel = selectBest(source, dest, router, true)
  // pemenang (A2->Z1) memakai seg-a2z1 yang strand-nya penuh
  assert.equal(sel.winner?.capacityStatus, 'none')
  assert.equal(sel.winner?.backbone.minSpareStrands, 0)
})

test('portStatus: node penuh -> none, tipis -> tight, longgar -> ok', () => {
  assert.equal(portStatus(node('x', 'FO_HUB', 0, 0, 100, 100)), 'none')
  assert.equal(portStatus(node('x', 'FO_HUB', 0, 0, 100, 96)), 'tight') // spare 4 <= 8
  assert.equal(portStatus(node('x', 'FO_HUB', 0, 0, 100, 50)), 'ok')
})

test('tanpa A’: E2E = biaya akses, pemenang = akses termurah', () => {
  const sel = selectBest(source, [], router, false)
  assert.equal(sel.winner?.sourceId, 'A2')
  assert.equal(sel.winner?.destId, '')
  const s2 = sel.sourceCandidates.find((c) => c.node.id === 'A2')
  assert.equal(s2?.e2eCostIdr, 100_000_000)
})

test('backbone route mengikuti geometri segment dan menjumlah reuse cost', () => {
  const path = router.route('A1', 'Z1')
  assert.equal(path.found, true)
  assert.equal(path.lengthM, 5000)
  assert.equal(path.reuseCostIdr, 5000 * 40_000)
  assert.equal(path.segmentIds[0], 'seg-a1z1')
})
