import type { InstallMethod, RoadEdge, MethodBreakdown } from '../types/domain'
import type { EdgeConstraint } from './constraints'
import { ACCESS_RATE_PER_M } from '../config/rates'

// =============================================================================
// M1: Cost model sadar-metode. Menutup gap tarif flat per km.
//
// methodForEdge menentukan metode konstruksi per edge dari highway tag dan
// constraint. edgeCostIdr menghitung biaya = lengthM * rate(method) * multiplier.
// Output rute membawa methodBreakdown (meter per metode) agar estimasi dapat
// diuraikan, bukan satu angka gelap.
// =============================================================================

export type RateTable = Record<InstallMethod, number>

/**
 * Highway tag besar (arteri/tol) cenderung underground; jalan kecil bertiang
 * cenderung aerial. Boring hanya muncul lewat methodForce constraint
 * (penyeberangan sungai/rel).
 */
const UNDERGROUND_HIGHWAYS = new Set<string>([
  'motorway',
  'trunk',
  'primary',
  'motorway_link',
  'trunk_link',
  'primary_link',
])

/** Metode konstruksi untuk satu edge. methodForce constraint meng-override. */
export function methodForEdge(edge: RoadEdge, ec: EdgeConstraint): InstallMethod {
  if (ec.methodForce) return ec.methodForce
  if (UNDERGROUND_HIGHWAYS.has(edge.highway)) return 'underground'
  return 'aerial'
}

/** Biaya satu edge: panjang * tarif metode * pengali constraint. */
export function edgeCostIdr(
  lengthM: number,
  method: InstallMethod,
  costMultiplier: number,
  rates: RateTable = ACCESS_RATE_PER_M,
): number {
  return lengthM * rates[method] * costMultiplier
}

export function emptyBreakdown(): MethodBreakdown {
  return { aerialM: 0, undergroundM: 0, boringM: 0 }
}

export function addMethodMeters(
  b: MethodBreakdown,
  method: InstallMethod,
  meters: number,
): void {
  if (method === 'aerial') b.aerialM += meters
  else if (method === 'underground') b.undergroundM += meters
  else b.boringM += meters
}

export interface EdgeCostResult {
  method: InstallMethod
  costIdr: number
  blocked: boolean
}

/** Klasifikasi + biaya satu edge dalam satu langkah (dipakai saat membangun graph). */
export function classifyAndCost(
  edge: RoadEdge,
  ec: EdgeConstraint,
  rates: RateTable = ACCESS_RATE_PER_M,
): EdgeCostResult {
  if (ec.blocked) {
    return { method: 'boring', costIdr: Infinity, blocked: true }
  }
  const method = methodForEdge(edge, ec)
  const costIdr = edgeCostIdr(edge.lengthM, method, ec.costMultiplier, rates)
  return { method, costIdr, blocked: false }
}
