import * as Comlink from 'comlink'
import type { AnalysisApi } from './analysis.worker'

// Membuat satu instance worker analisis dan membungkusnya dengan Comlink.
// Dipakai store untuk memanggil engine dari UI thread.
export function createAnalysisClient(): Comlink.Remote<AnalysisApi> {
  const worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), {
    type: 'module',
  })
  return Comlink.wrap<AnalysisApi>(worker)
}
