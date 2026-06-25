import Flatbush from 'flatbush'
import { lineString, point, booleanIntersects, booleanPointInPolygon } from '@turf/turf'
import type { ConstraintPolygon, RoadEdge } from '../types/domain'

// =============================================================================
// M2: Constraint layer. Menutup gap ketiadaan kesadaran kendala.
//
// Membangun Flatbush index atas bbox seluruh ConstraintPolygon (polygon sedikit,
// query edge banyak → index wajib). classifyEdge melakukan query index untuk
// kandidat polygon, lalu uji intersect presisi (Turf), lalu ambil severity
// terketat. Agregasi: hard mengalahkan soft; antar soft ambil multiplier
// tertinggi dan methodForce terketat (boring lebih ketat dari underground).
// =============================================================================

export type ForcedMethod = 'underground' | 'boring' | null

export interface EdgeConstraint {
  /** true bila edge kena polygon hard (impassable). */
  blocked: boolean
  /** metode yang dipaksakan oleh soft constraint terketat. */
  methodForce: ForcedMethod
  /** pengali biaya dari soft constraint tertinggi; 1 bila tidak ada. */
  costMultiplier: number
  /** kategori constraint yang terkena (untuk flag/UI). */
  categories: string[]
}

export const NO_CONSTRAINT: EdgeConstraint = {
  blocked: false,
  methodForce: null,
  costMultiplier: 1,
  categories: [],
}

function strictness(m: ForcedMethod): number {
  return m === 'boring' ? 2 : m === 'underground' ? 1 : 0
}

type Bbox = [number, number, number, number]

function geomBbox(coords: ReadonlyArray<[number, number]>): Bbox {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of coords) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  return [minX, minY, maxX, maxY]
}

function polygonBbox(poly: ConstraintPolygon): Bbox {
  const outer = poly.geometry.coordinates[0] as [number, number][]
  return geomBbox(outer)
}

export class ConstraintIndex {
  private readonly index: Flatbush | null
  private readonly polygons: ReadonlyArray<ConstraintPolygon>

  constructor(polygons: ReadonlyArray<ConstraintPolygon>) {
    this.polygons = polygons
    if (polygons.length === 0) {
      this.index = null
      return
    }
    this.index = new Flatbush(polygons.length)
    for (const p of polygons) {
      const bb = polygonBbox(p)
      this.index.add(bb[0], bb[1], bb[2], bb[3])
    }
    this.index.finish()
  }

  /** Kandidat polygon yang bbox-nya menyinggung bbox query. */
  private candidates(bb: Bbox): number[] {
    if (!this.index) return []
    return this.index.search(bb[0], bb[1], bb[2], bb[3])
  }

  private intersectsPolyline(
    coords: ReadonlyArray<[number, number]>,
    poly: ConstraintPolygon,
  ): boolean {
    const line = lineString(coords as [number, number][])
    if (booleanIntersects(line, poly.geometry)) return true
    // pengaman: garis sepenuhnya di dalam polygon tanpa memotong batas
    return booleanPointInPolygon(point(coords[0]), poly.geometry)
  }

  /** Klasifikasi satu edge jalan terhadap seluruh constraint. */
  classifyEdge(edge: RoadEdge): EdgeConstraint {
    if (!this.index) return NO_CONSTRAINT
    const bb = geomBbox(edge.geom)
    const cand = this.candidates(bb)
    if (cand.length === 0) return NO_CONSTRAINT

    let blocked = false
    let methodForce: ForcedMethod = null
    let costMultiplier = 1
    const categories: string[] = []

    for (const i of cand) {
      const poly = this.polygons[i]
      if (!this.intersectsPolyline(edge.geom, poly)) continue
      categories.push(poly.category)
      if (poly.severity === 'hard') {
        blocked = true
        continue
      }
      if (poly.costMultiplier > costMultiplier) costMultiplier = poly.costMultiplier
      if (strictness(poly.methodForce) > strictness(methodForce)) {
        methodForce = poly.methodForce
      }
    }

    const uniqueCats = [...new Set(categories)]
    if (blocked) {
      return { blocked: true, methodForce: null, costMultiplier: 1, categories: uniqueCats }
    }
    if (uniqueCats.length === 0) return NO_CONSTRAINT
    return { blocked: false, methodForce, costMultiplier, categories: uniqueCats }
  }

  /** Apakah sebuah polyline memotong polygon HARD mana pun (untuk flag reroute). */
  lineHitsHard(coords: ReadonlyArray<[number, number]>): boolean {
    if (!this.index || coords.length < 2) return false
    const bb = geomBbox(coords)
    for (const i of this.candidates(bb)) {
      const poly = this.polygons[i]
      if (poly.severity !== 'hard') continue
      if (this.intersectsPolyline(coords, poly)) return true
    }
    return false
  }
}
