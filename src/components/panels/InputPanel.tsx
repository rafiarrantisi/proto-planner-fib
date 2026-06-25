import { Play, Sparkles } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { Card, SectionTitle } from '../ui/Card'
import { PointInput } from './PointInput'
import { SITE_TYPE_META, SITE_TYPE_ORDER } from '../../lib/domain-meta'
import { cn } from '../../lib/cn'

export function InputPanel() {
  const siteTypeFilter = useAppStore((s) => s.siteTypeFilter)
  const toggleSiteType = useAppStore((s) => s.toggleSiteType)
  const radiusKm = useAppStore((s) => s.radiusKm)
  const setRadius = useAppStore((s) => s.setRadius)
  const limit = useAppStore((s) => s.limit)
  const setLimit = useAppStore((s) => s.setLimit)
  const run = useAppStore((s) => s.run)
  const loadDemo = useAppStore((s) => s.loadDemo)
  const running = useAppStore((s) => s.running)
  const status = useAppStore((s) => s.status)
  const a = useAppStore((s) => s.a)

  const canRun = status === 'ready' && !!a && !running

  return (
    <Card className="p-3">
      <SectionTitle hint="meniru input desk survey">Input order</SectionTitle>

      <div className="mt-3 space-y-2">
        <PointInput which="a" label="A" color="#1d4ed8" />
        <PointInput which="aprime" label="A’" color="#7c3aed" optional />
      </div>

      <div className="mt-3">
        <span className="text-[10px] uppercase tracking-wide text-ink-subtle">
          Filter Site Type
        </span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {SITE_TYPE_ORDER.map((t) => {
            const active = siteTypeFilter.includes(t)
            const meta = SITE_TYPE_META[t]
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleSiteType(t)}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                  active ? 'text-white' : 'bg-paper-card text-ink-muted hover:border-brand',
                )}
                style={
                  active
                    ? { background: meta.color, borderColor: meta.color }
                    : { borderColor: '#e3e7ef' }
                }
              >
                {meta.label}
              </button>
            )
          })}
        </div>
        <p className="mt-1 text-[10px] text-ink-subtle">
          Kosong sama dengan semua tipe.
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wide text-ink-subtle">
            Radius: {radiusKm} km
          </span>
          <input
            type="range"
            min={1}
            max={8}
            step={0.5}
            value={radiusKm}
            onChange={(e) => setRadius(parseFloat(e.target.value))}
            className="accent-brand"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wide text-ink-subtle">
            Limit kandidat: {limit}
          </span>
          <input
            type="range"
            min={2}
            max={6}
            step={1}
            value={limit}
            onChange={(e) => setLimit(parseInt(e.target.value, 10))}
            className="accent-brand"
          />
        </label>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={run}
          disabled={!canRun}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-editorial transition hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play size={15} />
          {running ? 'Menghitung…' : 'Jalankan analisis'}
        </button>
        <button
          type="button"
          onClick={loadDemo}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-line bg-paper-card px-3 py-2.5 text-sm font-medium text-ink-soft transition hover:border-brand hover:text-brand"
          title="Muat titik contoh demo"
        >
          <Sparkles size={15} />
          Contoh
        </button>
      </div>
      {status !== 'ready' ? (
        <p className="mt-2 text-center text-[11px] text-ink-subtle">
          {status === 'initializing'
            ? 'Memuat data dan membangun engine…'
            : status === 'error'
              ? 'Gagal memuat engine.'
              : 'Menyiapkan…'}
        </p>
      ) : null}
    </Card>
  )
}
