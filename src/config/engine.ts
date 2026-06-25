// =============================================================================
// Parameter tuning engine. Terpisah dari rates agar mudah dibaca.
// =============================================================================

/** Biaya sentinel untuk edge hard-block; diperlakukan tak terhingga oleh pathfinder. */
export const HARD_BLOCK_COST = 1e15

/** Ambang untuk memperlakukan biaya sebagai hard-block saat membangun graph. */
export const HARD_BLOCK_THRESHOLD = 1e14

// -----------------------------------------------------------------------------
// Pemilihan kandidat node (M4)
// -----------------------------------------------------------------------------
export const CANDIDATE_DEFAULTS = {
  radiusKm: 4,
  limit: 4,
} as const

// -----------------------------------------------------------------------------
// Kapasitas (M4): ambang penanda status kapasitas
// -----------------------------------------------------------------------------
export const CAPACITY = {
  /** spare port di bawah ini (tapi > 0) ditandai 'tight'. */
  portTightSpare: 8,
  /** spare strand minimum sepanjang jalur backbone di bawah ini (tapi > 0) ditandai 'tight'. */
  strandTightSpare: 4,
} as const

// -----------------------------------------------------------------------------
// Clustering (M5): batas kapasitas titik distribusi & radius drop
// -----------------------------------------------------------------------------
export const CLUSTER = {
  /** kapasitas port satu titik distribusi (ODP). Cluster melebihi ini dipecah. */
  maxPortsPerHub: 8,
  /** radius maksimum drop dari titik distribusi (meter). Cluster melebihi ini dipecah. */
  maxRadiusM: 300,
  /** batas kedalaman rekursi pengaman. */
  maxRecursionDepth: 12,
} as const
