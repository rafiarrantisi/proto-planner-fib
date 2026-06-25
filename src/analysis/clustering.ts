import { kmeans } from 'ml-kmeans'
import { haversineM } from './geo'
import type { RoadRouter } from './routing'
import { BackboneRouter, portStatus } from './node-selection'
import { ACCESS_RATE_PER_M } from '../config/rates'
import { CLUSTER } from '../config/engine'
import type {
  BackboneNode,
  BatchResult,
  ClusterDrop,
  ClusterResult,
  LatLng,
} from '../types/domain'

// =============================================================================
// M5: Optimasi cluster. Menutup gap perhitungan per-order yang independen.
//
// Recursive capacity-aware k-means: bila sebuah cluster melebihi kapasitas port
// titik distribusi atau melebihi radius, pecah lagi (k-means k=2), rekursi
// hingga seluruh cluster memenuhi dua batasan. Centroid di-snap ke node jalan,
// feeder ke backbone terdekat via M3, drop pendek ke tiap permintaan.
//
// Catatan upgrade (TIDAK diimplementasikan, cukup dokumentasi): metode rigor
// adalah constrained k-means via min-cost-flow (capacitated facility location
// problem, NP-hard). Recursive split cukup untuk prototype.
// =============================================================================

function centroidOf(pts: LatLng[]): LatLng {
  let lat = 0
  let lng = 0
  for (const p of pts) {
    lat += p.lat
    lng += p.lng
  }
  return { lat: lat / pts.length, lng: lng / pts.length }
}

function radiusOf(pts: LatLng[], c: LatLng): number {
  let max = 0
  for (const p of pts) {
    const d = haversineM(c.lat, c.lng, p.lat, p.lng)
    if (d > max) max = d
  }
  return max
}

/** Recursive split: pecah cluster yang melebihi kapasitas/radius via k-means k=2. */
function recursiveSplit(pts: LatLng[], depth: number): LatLng[][] {
  const c = centroidOf(pts)
  const r = radiusOf(pts, c)
  const withinCapacity = pts.length <= CLUSTER.maxPortsPerHub
  const withinRadius = r <= CLUSTER.maxRadiusM
  if ((withinCapacity && withinRadius) || pts.length <= 1 || depth >= CLUSTER.maxRecursionDepth) {
    return [pts]
  }

  const data = pts.map((p) => [p.lng, p.lat])
  let clusters: number[]
  try {
    const res = kmeans(data, 2, { initialization: 'kmeans++', seed: 1, maxIterations: 100 })
    clusters = res.clusters
  } catch {
    return [pts]
  }
  const a = pts.filter((_, i) => clusters[i] === 0)
  const b = pts.filter((_, i) => clusters[i] === 1)
  if (a.length === 0 || b.length === 0) return [pts] // tidak bisa dipecah
  return [...recursiveSplit(a, depth + 1), ...recursiveSplit(b, depth + 1)]
}

function nearestBackbone(point: LatLng, nodes: ReadonlyArray<BackboneNode>): BackboneNode | null {
  let best: BackboneNode | null = null
  let bd = Infinity
  for (const n of nodes) {
    const d = haversineM(point.lat, point.lng, n.lat, n.lng)
    if (d < bd) {
      bd = d
      best = n
    }
  }
  return best
}

export function runClustering(
  roadRouter: RoadRouter,
  _backboneRouter: BackboneRouter,
  nodes: ReadonlyArray<BackboneNode>,
  demand: LatLng[],
): BatchResult {
  const groups = recursiveSplit(demand, 0)

  const clusters: ClusterResult[] = []
  let sharedTotalIdr = 0

  groups.forEach((pts, idx) => {
    const rawCentroid = centroidOf(pts)
    // snap centroid ke node jalan valid
    const snap = roadRouter.snap(rawCentroid.lat, rawCentroid.lng)
    const distributionPoint: LatLng = { lat: snap.node.lat, lng: snap.node.lng }

    const backboneNode = nearestBackbone(distributionPoint, nodes)
    const feederPath = backboneNode
      ? roadRouter.routeAccess(
          distributionPoint.lat,
          distributionPoint.lng,
          backboneNode.lat,
          backboneNode.lng,
        )
      : null

    const drops: ClusterDrop[] = pts.map((p) => {
      const lengthM = haversineM(distributionPoint.lat, distributionPoint.lng, p.lat, p.lng)
      return {
        geometry: {
          type: 'LineString',
          coordinates: [
            [distributionPoint.lng, distributionPoint.lat],
            [p.lng, p.lat],
          ],
        },
        lengthM,
        costIdr: lengthM * ACCESS_RATE_PER_M.aerial,
      }
    })

    const feederCost = feederPath ? feederPath.totalCostIdr : 0
    const dropsCost = drops.reduce((s, d) => s + d.costIdr, 0)
    const sharedCostIdr = feederCost + dropsCost
    sharedTotalIdr += sharedCostIdr

    clusters.push({
      id: `cluster-${idx}`,
      distributionPoint,
      demandPoints: pts,
      feeder: {
        geometry: feederPath
          ? feederPath.geometry
          : { type: 'LineString', coordinates: [] },
        lengthM: feederPath ? feederPath.lengthM : 0,
        costIdr: feederCost,
        toNodeId: backboneNode ? backboneNode.id : '',
        capacityStatus: backboneNode ? portStatus(backboneNode) : 'none',
      },
      drops,
      sharedCostIdr,
      radiusM: radiusOf(pts, distributionPoint),
    })
  })

  // Pembanding: tiap permintaan dibangun akses independen ke backbone terdekat.
  const independentRoutes: Array<{ geometry: BatchResult['independentRoutes'][number]['geometry']; costIdr: number }> = []
  let independentTotalIdr = 0
  for (const p of demand) {
    const node = nearestBackbone(p, nodes)
    if (!node) continue
    const route = roadRouter.routeAccess(p.lat, p.lng, node.lat, node.lng)
    independentTotalIdr += route.totalCostIdr
    independentRoutes.push({ geometry: route.geometry, costIdr: route.totalCostIdr })
  }

  const savingIdr = independentTotalIdr - sharedTotalIdr
  const savingPct = independentTotalIdr > 0 ? (savingIdr / independentTotalIdr) * 100 : 0

  return {
    clusters,
    independentRoutes,
    sharedTotalIdr,
    independentTotalIdr,
    savingIdr,
    savingPct,
  }
}
