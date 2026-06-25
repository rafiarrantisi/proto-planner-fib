import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runClustering } from './clustering'
import { RoadRouter } from './routing'
import { BackboneRouter } from './node-selection'
import { ConstraintIndex } from './constraints'
import { haversineM } from './geo'
import { CLUSTER } from '../config/engine'
import type {
  RoadGraphData,
  RoadNode,
  RoadEdge,
  BackboneData,
  LatLng,
} from '../types/domain'

// Grid jalan sintetis kecil agar routing akses berfungsi tanpa data nyata.
function gridRoad(): RoadGraphData {
  const nodes: RoadNode[] = []
  const idAt = new Map<string, number>()
  const N = 12
  const step = 0.001 // ~111 m
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const id = nodes.length
      idAt.set(`${i},${j}`, id)
      nodes.push({ id, lat: -6.29 + i * step, lng: 106.79 + j * step })
    }
  }
  const edges: RoadEdge[] = []
  const link = (a: number, b: number) => {
    const na = nodes[a]
    const nb = nodes[b]
    edges.push({
      a,
      b,
      lengthM: haversineM(na.lat, na.lng, nb.lat, nb.lng),
      highway: 'residential',
      geom: [
        [na.lng, na.lat],
        [nb.lng, nb.lat],
      ],
    })
  }
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      if (j + 1 < N) link(idAt.get(`${i},${j}`)!, idAt.get(`${i},${j + 1}`)!)
      if (i + 1 < N) link(idAt.get(`${i},${j}`)!, idAt.get(`${i + 1},${j}`)!)
    }
  }
  return {
    bbox: [106.79, -6.29, 106.79 + N * step, -6.29 + N * step],
    nodes,
    edges,
    meta: { generatedAt: '', source: 'test', nodeCount: nodes.length, edgeCount: edges.length, compressedNodes: 0 },
  }
}

const road = gridRoad()
const router = new RoadRouter(road, new ConstraintIndex([]))

const backbone: BackboneData = {
  nodes: [
    { id: 'BB1', name: 'BB1', siteType: 'METRO_E', lat: -6.2955, lng: 106.7955, portCapacityTotal: 1152, portCapacityUsed: 100 },
  ],
  segments: [],
  meta: { generatedAt: '', seed: 't', nodeCount: 1, segmentCount: 0 },
}
const backboneRouter = new BackboneRouter(backbone)

test('cluster menghormati kapasitas: tiap cluster <= maxPortsPerHub', () => {
  // 14 titik rapat dalam satu area -> harus dipecah agar tiap cluster <= kapasitas
  const demand: LatLng[] = []
  for (let k = 0; k < 14; k++) {
    demand.push({ lat: -6.285 + (k % 4) * 0.0004, lng: 106.795 + Math.floor(k / 4) * 0.0004 })
  }
  const res = runClustering(router, backboneRouter, backbone.nodes, demand)
  assert.ok(res.clusters.length >= 2, 'lebih dari satu cluster untuk 14 titik')
  for (const c of res.clusters) {
    assert.ok(
      c.demandPoints.length <= CLUSTER.maxPortsPerHub,
      `cluster ${c.id} (${c.demandPoints.length}) melebihi kapasitas ${CLUSTER.maxPortsPerHub}`,
    )
  }
  // semua titik permintaan teralokasi
  const total = res.clusters.reduce((s, c) => s + c.demandPoints.length, 0)
  assert.equal(total, demand.length)
})

test('cluster menghormati radius: radius tiap cluster <= maxRadiusM', () => {
  const demand: LatLng[] = []
  // sebar lebar agar radius melanggar dan memaksa split
  for (let k = 0; k < 8; k++) {
    demand.push({ lat: -6.288 + k * 0.0009, lng: 106.795 + k * 0.0009 })
  }
  const res = runClustering(router, backboneRouter, backbone.nodes, demand)
  for (const c of res.clusters) {
    assert.ok(
      c.radiusM <= CLUSTER.maxRadiusM + 1,
      `radius cluster ${c.id} (${c.radiusM.toFixed(0)} m) melebihi ${CLUSTER.maxRadiusM} m`,
    )
  }
})

test('solusi cluster bersama lebih murah dari akses independen', () => {
  const demand: LatLng[] = []
  for (let k = 0; k < 8; k++) {
    demand.push({ lat: -6.285 + (k % 4) * 0.0003, lng: 106.796 + Math.floor(k / 4) * 0.0003 })
  }
  const res = runClustering(router, backboneRouter, backbone.nodes, demand)
  assert.ok(res.sharedTotalIdr > 0)
  assert.ok(res.independentTotalIdr > 0)
  assert.ok(
    res.sharedTotalIdr < res.independentTotalIdr,
    'gabungan cluster harus lebih murah dari akses independen tiap titik',
  )
  assert.ok(res.savingIdr > 0)
})
