import type { InstallMethod } from '../types/domain'

// =============================================================================
// Cost model rates. Seluruh angka ILUSTRATIF dan dapat dikalibrasi di satu
// tempat ini. Yang transferable adalah STRUKTUR RASIO, bukan absolut rupiah.
//
// Grounding rasio: Fiber Broadband Association / Cartesian, Fiber Deployment
// Cost Annual Report 2025 (dirilis awal 2026), data Amerika Serikat:
//   - aerial sebagai basis (faktor 1.0), median ~8 USD/ft
//   - underground ~2.3x aerial (median ~18 USD/ft); urban padat dapat ~3.5x
//   - boring (directional boring) ~3.5x sebagai default konservatif penyeberangan
// Absolut rupiah di bawah adalah tebakan kasar konteks Indonesia, WAJIB dikalibrasi.
// =============================================================================

/** Basis biaya aerial baru per meter (IDR). Titik kalibrasi tunggal. */
export const AERIAL_BASE_PER_M = 150_000

/** Rasio default terhadap basis aerial. */
export const METHOD_RATIO: Record<InstallMethod, number> = {
  aerial: 1.0,
  underground: 2.3,
  boring: 3.5,
}

/** Tarif AKSES BARU per meter per metode (IDR). Pembangunan greenfield. */
export const ACCESS_RATE_PER_M: Record<InstallMethod, number> = {
  aerial: AERIAL_BASE_PER_M * METHOD_RATIO.aerial,
  underground: AERIAL_BASE_PER_M * METHOD_RATIO.underground,
  boring: AERIAL_BASE_PER_M * METHOD_RATIO.boring,
}

/** Rate termurah di seluruh metode akses. Dipakai sebagai dasar heuristic A*. */
export const ACCESS_RATE_MIN_PER_M = Math.min(
  ACCESS_RATE_PER_M.aerial,
  ACCESS_RATE_PER_M.underground,
  ACCESS_RATE_PER_M.boring,
)

/**
 * Tarif BACKBONE REUSE per meter (IDR). Memakai spare strand pada kabel
 * existing: tidak ada pembangunan baru, hanya splicing/patching/lease, jauh
 * lebih murah dari akses baru. Uniform (tidak tergantung metode lama).
 */
export const BACKBONE_REUSE_PER_M = 40_000

/**
 * Tarif FLAT naive per meter (IDR) untuk estimasi worst case desk survey lama:
 * seluruh rute A ke A' diperlakukan sebagai pembangunan baru dengan satu tarif,
 * mengabaikan infrastruktur existing. Sengaja tinggi (mendekati underground).
 */
export const NAIVE_FLAT_PER_M = 250_000

// -----------------------------------------------------------------------------
// Modifier opsional level proyek (didokumentasikan; default TIDAK diterapkan
// agar angka demo bersih). Diekspos untuk transparansi kalibrasi.
// -----------------------------------------------------------------------------
export const OPTIONAL_MODIFIERS = {
  /** direct burial ~40% lebih murah dari konduit baru → faktor 0.6 pada underground. */
  reuseConduitUndergroundFactor: 0.6,
  /** make-ready (tiang sewa) ~+20% pada aerial. */
  makeReadyAerialFactor: 1.2,
  /** engineering & permitting ~+12% level proyek. */
  engineeringPermitFactor: 1.12,
} as const

/** Catatan kecil yang ditampilkan di dekat setiap angka biaya pada UI. */
export const RATE_DISCLAIMER =
  'Tarif ilustratif; rasio berbasis FBA/Cartesian 2025, absolut perlu kalibrasi.'
