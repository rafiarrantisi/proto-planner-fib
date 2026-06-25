import { create } from 'zustand'
import { createAnalysisClient } from '../workers/client'
import { CANDIDATE_DEFAULTS } from '../config/engine'
import { DEMO_POINT_A, DEMO_POINT_APRIME, BATCH_EXAMPLE } from '../config/area'
import type {
  BackboneData,
  BatchResult,
  ConstraintData,
  DeskSurveyResult,
  LatLng,
  PairEvaluation,
  SiteType,
} from '../types/domain'

type Status = 'idle' | 'initializing' | 'ready' | 'error'
type Tab = 'per-order' | 'batch'
type PickMode = 'a' | 'aprime' | 'batch' | null

interface EngineStats {
  nodes: number
  edges: number
  blockedEdges: number
  costLinks: number
  backboneNodes: number
}

interface AppState {
  status: Status
  errorMessage: string | null
  stats: EngineStats | null
  tab: Tab

  // data tampilan (peta)
  backbone: BackboneData | null
  constraints: ConstraintData | null

  // input per-order
  a: LatLng | null
  aprime: LatLng | null
  siteTypeFilter: SiteType[]
  radiusKm: number
  limit: number
  pickMode: PickMode

  // hasil per-order
  running: boolean
  result: DeskSurveyResult | null
  selectedSourceId: string | null
  selectedDestId: string | null
  selectedPair: PairEvaluation | null
  /** rincian estimasi hanya tampil setelah pengguna klik Hitung. */
  detailShown: boolean

  // batch (mode cluster)
  batchPoints: LatLng[]
  batchResult: BatchResult | null
  batchRunning: boolean

  // toggle peta
  showConstraints: boolean
  showBackbone: boolean
  aboutOpen: boolean

  // actions
  init: () => Promise<void>
  setTab: (t: Tab) => void
  setPoint: (which: 'a' | 'aprime', p: LatLng | null) => void
  setPickMode: (m: PickMode) => void
  handleMapClick: (p: LatLng) => void
  toggleSiteType: (s: SiteType) => void
  setRadius: (km: number) => void
  setLimit: (n: number) => void
  loadDemo: () => void
  run: () => Promise<void>
  selectSource: (id: string) => Promise<void>
  selectDest: (id: string) => Promise<void>
  showDetail: () => void
  setShowConstraints: (v: boolean) => void
  setShowBackbone: (v: boolean) => void
  setAboutOpen: (v: boolean) => void

  // batch actions
  addBatchPoint: (p: LatLng) => void
  clearBatch: () => void
  loadBatchExample: () => void
  runBatch: () => Promise<void>
}

// Client worker sebagai singleton modul (tidak masuk state reaktif).
const client = createAnalysisClient()

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Gagal memuat ${url}: ${res.status}`)
  return (await res.json()) as T
}

export const useAppStore = create<AppState>((set, get) => ({
  status: 'idle',
  errorMessage: null,
  stats: null,
  tab: 'per-order',

  backbone: null,
  constraints: null,

  a: null,
  aprime: null,
  siteTypeFilter: [],
  radiusKm: CANDIDATE_DEFAULTS.radiusKm,
  limit: CANDIDATE_DEFAULTS.limit,
  pickMode: null,

  running: false,
  result: null,
  selectedSourceId: null,
  selectedDestId: null,
  selectedPair: null,
  detailShown: false,

  batchPoints: [],
  batchResult: null,
  batchRunning: false,

  showConstraints: true,
  showBackbone: true,
  aboutOpen: false,

  init: async () => {
    if (get().status === 'initializing' || get().status === 'ready') return
    set({ status: 'initializing', errorMessage: null })
    try {
      const base = import.meta.env.BASE_URL
      const [stats, backbone, constraints] = await Promise.all([
        client.init(),
        fetchJson<BackboneData>(`${base}data/backbone.json`),
        fetchJson<ConstraintData>(`${base}data/constraints.json`),
      ])
      set({ status: 'ready', stats, backbone, constraints })
    } catch (err) {
      set({ status: 'error', errorMessage: String(err) })
    }
  },

  setTab: (tab) => set({ tab }),

  setPoint: (which, p) =>
    set(which === 'a' ? { a: p } : { aprime: p }),

  setPickMode: (pickMode) => set({ pickMode }),

  handleMapClick: (p) => {
    const { pickMode } = get()
    if (pickMode === 'a') set({ a: p, pickMode: null })
    else if (pickMode === 'aprime') set({ aprime: p, pickMode: null })
    else if (pickMode === 'batch') set((st) => ({ batchPoints: [...st.batchPoints, p] }))
  },

  toggleSiteType: (s) =>
    set((st) => ({
      siteTypeFilter: st.siteTypeFilter.includes(s)
        ? st.siteTypeFilter.filter((x) => x !== s)
        : [...st.siteTypeFilter, s],
    })),

  setRadius: (radiusKm) => set({ radiusKm }),
  setLimit: (limit) => set({ limit }),

  loadDemo: () =>
    set({
      a: { lat: DEMO_POINT_A.lat, lng: DEMO_POINT_A.lng },
      aprime: { lat: DEMO_POINT_APRIME.lat, lng: DEMO_POINT_APRIME.lng },
      siteTypeFilter: [],
      pickMode: null,
    }),

  run: async () => {
    const { a, aprime, siteTypeFilter, radiusKm, limit, status } = get()
    if (status !== 'ready' || !a) return
    set({ running: true })
    try {
      const result = await client.runPerOrder({
        a,
        aprime,
        siteTypeFilter: siteTypeFilter.length > 0 ? siteTypeFilter : null,
        radiusKm,
        limit,
      })
      const w = result.winner
      set({
        result,
        running: false,
        selectedSourceId: w ? w.sourceId : null,
        selectedDestId: w && w.destId ? w.destId : null,
        selectedPair: w,
        detailShown: false,
      })
    } catch (err) {
      set({ running: false, errorMessage: String(err) })
    }
  },

  selectSource: async (id) => {
    const { a, aprime, selectedDestId } = get()
    if (!a) return
    set({ selectedSourceId: id })
    const pair = await client.evaluatePair(a, id, aprime, aprime ? selectedDestId : null)
    set({ selectedPair: pair })
  },

  selectDest: async (id) => {
    const { a, aprime, selectedSourceId } = get()
    if (!a || !aprime || !selectedSourceId) {
      set({ selectedDestId: id })
      return
    }
    set({ selectedDestId: id })
    const pair = await client.evaluatePair(a, selectedSourceId, aprime, id)
    set({ selectedPair: pair })
  },

  showDetail: () => set({ detailShown: true }),

  setShowConstraints: (showConstraints) => set({ showConstraints }),
  setShowBackbone: (showBackbone) => set({ showBackbone }),
  setAboutOpen: (aboutOpen) => set({ aboutOpen }),

  addBatchPoint: (p) => set((st) => ({ batchPoints: [...st.batchPoints, p] })),
  clearBatch: () => set({ batchPoints: [], batchResult: null, pickMode: null }),
  loadBatchExample: () =>
    set({ batchPoints: BATCH_EXAMPLE.map((p) => ({ ...p })), batchResult: null, pickMode: null }),

  runBatch: async () => {
    const { batchPoints, status } = get()
    if (status !== 'ready' || batchPoints.length < 2) return
    set({ batchRunning: true })
    try {
      const batchResult = await client.runBatch({ points: batchPoints })
      set({ batchResult, batchRunning: false })
    } catch (err) {
      set({ batchRunning: false, errorMessage: String(err) })
    }
  },
}))
