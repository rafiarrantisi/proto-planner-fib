import * as Comlink from 'comlink'
import { DeskSurveyEngine, type PerOrderInput, type EngineData } from '../analysis/pipeline'
import type { BatchInput, LatLng } from '../types/domain'

// =============================================================================
// Web Worker: membungkus DeskSurveyEngine via Comlink agar seluruh komputasi
// berat (build graph 35k edge, routing, evaluasi pasangan) tidak membekukan UI.
// =============================================================================

let engine: DeskSurveyEngine | null = null

async function loadData(): Promise<EngineData> {
  // Path absolut dari BASE_URL: di dalam worker, fetch relatif akan resolve ke
  // lokasi modul worker (/src/workers/...), bukan root, sehingga 404.
  const base = import.meta.env.BASE_URL
  const [road, constraints, backbone] = await Promise.all([
    fetch(`${base}data/road-graph.json`).then((r) => r.json()),
    fetch(`${base}data/constraints.json`).then((r) => r.json()),
    fetch(`${base}data/backbone.json`).then((r) => r.json()),
  ])
  return { road, constraints, backbone }
}

const api = {
  /** Muat data statis + bangun engine sekali. Mengembalikan statistik. */
  async init() {
    if (!engine) {
      const data = await loadData()
      engine = new DeskSurveyEngine(data)
    }
    return engine.stats
  },
  runPerOrder(input: PerOrderInput) {
    if (!engine) throw new Error('Engine belum diinisialisasi')
    return engine.runPerOrder(input)
  },
  runBatch(input: BatchInput) {
    if (!engine) throw new Error('Engine belum diinisialisasi')
    return engine.runBatch(input)
  },
  evaluatePair(a: LatLng, siId: string, aprime: LatLng | null, djId: string | null) {
    if (!engine) throw new Error('Engine belum diinisialisasi')
    return engine.evaluatePair(a, siId, aprime, djId)
  },
}

export type AnalysisApi = typeof api

Comlink.expose(api)
