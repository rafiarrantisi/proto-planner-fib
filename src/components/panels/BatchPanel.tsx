import { MapPin, Play, Sparkles, Trash2, TrendingDown } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { Card, SectionTitle } from '../ui/Card'
import { CapacityBadge } from '../ui/Badge'
import { EstimateBar } from './EstimateBar'
import { formatIdr, formatIdrShort, formatDist, formatPct } from '../../lib/format'
import { RATE_DISCLAIMER } from '../../config/rates'
import { cn } from '../../lib/cn'

export function BatchPanel() {
  const status = useAppStore((s) => s.status)
  const pickMode = useAppStore((s) => s.pickMode)
  const setPickMode = useAppStore((s) => s.setPickMode)
  const batchPoints = useAppStore((s) => s.batchPoints)
  const batchResult = useAppStore((s) => s.batchResult)
  const batchRunning = useAppStore((s) => s.batchRunning)
  const loadBatchExample = useAppStore((s) => s.loadBatchExample)
  const clearBatch = useAppStore((s) => s.clearBatch)
  const runBatch = useAppStore((s) => s.runBatch)

  const adding = pickMode === 'batch'
  const canRun = status === 'ready' && batchPoints.length >= 2 && !batchRunning

  return (
    <div className="space-y-3">
      <Card className="p-3">
        <SectionTitle hint="metodologi ke-5">Optimasi cluster</SectionTitle>
        <p className="mt-2 text-xs leading-relaxed text-ink-muted">
          Taruh beberapa permintaan baru berdekatan, lalu gabungkan menjadi titik distribusi
          bersama. Bandingkan biaya cluster bersama versus akses independen tiap permintaan.
        </p>

        <div className="mt-3 flex gap-1.5">
          <button
            type="button"
            onClick={() => setPickMode(adding ? null : 'batch')}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-xs font-medium transition',
              adding
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-paper-card text-ink-soft hover:border-brand hover:text-brand',
            )}
          >
            <MapPin size={13} />
            {adding ? 'Klik peta untuk menaruh…' : 'Tambah titik'}
          </button>
        </div>

        <div className="mt-1.5 flex gap-1.5">
          <button
            type="button"
            onClick={loadBatchExample}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-line bg-paper-card px-2 py-1.5 text-xs font-medium text-ink-soft hover:border-brand hover:text-brand"
          >
            <Sparkles size={13} /> Contoh
          </button>
          <button
            type="button"
            onClick={clearBatch}
            className="flex items-center justify-center gap-1.5 rounded-md border border-line bg-paper-card px-2 py-1.5 text-xs font-medium text-ink-soft hover:border-constraint-hard hover:text-constraint-hard"
          >
            <Trash2 size={13} /> Bersihkan
          </button>
        </div>

        <div className="mt-2 text-[11px] text-ink-subtle">
          {batchPoints.length} titik permintaan
        </div>

        <button
          type="button"
          onClick={runBatch}
          disabled={!canRun}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-editorial transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play size={15} />
          {batchRunning ? 'Mengelompokkan…' : 'Jalankan clustering'}
        </button>
      </Card>

      {batchResult ? (
        <Card className="p-3">
          <SectionTitle hint={`${batchResult.clusters.length} cluster`}>Hasil cluster</SectionTitle>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-line bg-paper-sunken/50 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-ink-subtle">
                Akses independen
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums text-ink">
                {formatIdrShort(batchResult.independentTotalIdr)}
              </div>
              <p className="mt-0.5 text-[10px] text-ink-subtle">tiap permintaan dibangun sendiri</p>
            </div>
            <div className="rounded-lg border-2 border-emerald-200 bg-emerald-50/40 p-2.5">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                Cluster bersama
              </div>
              <div className="mt-1 text-lg font-bold tabular-nums text-emerald-800">
                {formatIdrShort(batchResult.sharedTotalIdr)}
              </div>
              <p className="mt-0.5 text-[10px] text-ink-subtle">feeder bersama + drop pendek</p>
            </div>
          </div>

          <div className="mt-3">
            <EstimateBar
              naive={batchResult.independentTotalIdr}
              segmented={batchResult.sharedTotalIdr}
              labelA="Independen"
              labelB="Cluster"
            />
          </div>

          {batchResult.savingIdr > 0 ? (
            <div className="mt-1 flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white">
              <TrendingDown size={16} />
              Hemat {formatIdr(batchResult.savingIdr)} ({formatPct(batchResult.savingPct)})
            </div>
          ) : null}

          <div className="mt-3 space-y-1.5">
            {batchResult.clusters.map((c, i) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-md border border-line bg-paper-card px-2.5 py-1.5 text-[11px]"
              >
                <div className="flex items-center gap-2">
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-orange-500 text-[9px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="text-ink-soft">{c.demandPoints.length} drop</span>
                  <span className="text-ink-subtle">radius {formatDist(c.radiusM)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-ink-muted">{formatIdrShort(c.sharedCostIdr)}</span>
                  <CapacityBadge status={c.feeder.capacityStatus} />
                </div>
              </div>
            ))}
          </div>

          <p className="mt-2 text-[10px] leading-tight text-ink-subtle">{RATE_DISCLAIMER}</p>
        </Card>
      ) : null}
    </div>
  )
}
