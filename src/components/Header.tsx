import { Info, Network } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { cn } from '../lib/cn'

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-md px-3 py-1.5 text-xs font-semibold transition',
        active ? 'bg-ink text-white' : 'text-ink-muted hover:bg-paper-sunken',
      )}
    >
      {children}
    </button>
  )
}

export function Header() {
  const tab = useAppStore((s) => s.tab)
  const setTab = useAppStore((s) => s.setTab)
  const stats = useAppStore((s) => s.stats)
  const status = useAppStore((s) => s.status)
  const setAboutOpen = useAppStore((s) => s.setAboutOpen)

  return (
    <header className="flex items-center justify-between gap-4 border-b border-line bg-paper-card px-4 py-2.5">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink text-white">
          <Network size={18} />
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-sm font-bold leading-tight text-ink">
            Cost-Aware Desk Survey Engine
          </h1>
          <p className="hidden truncate text-[11px] leading-tight text-ink-subtle sm:block">
            Prototype metodologi di atas graph nyata OSM dengan data jaringan sintetis
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3">
        <div className="flex gap-1 rounded-lg border border-line bg-paper p-0.5">
          <TabButton active={tab === 'per-order'} onClick={() => setTab('per-order')}>
            Per order
          </TabButton>
          <TabButton active={tab === 'batch'} onClick={() => setTab('batch')}>
            Batch cluster
          </TabButton>
        </div>

        {stats ? (
          <div className="hidden items-center gap-3 rounded-lg border border-line bg-paper px-3 py-1 text-[10px] text-ink-muted lg:flex">
            <span>
              <span className="font-semibold text-ink-soft">{stats.nodes.toLocaleString('id-ID')}</span> node jalan
            </span>
            <span>
              <span className="font-semibold text-ink-soft">{stats.edges.toLocaleString('id-ID')}</span> edge
            </span>
            <span>
              <span className="font-semibold text-ink-soft">{stats.backboneNodes}</span> node backbone
            </span>
          </div>
        ) : (
          <span className="text-[11px] text-ink-subtle">
            {status === 'initializing' ? 'Memuat engine…' : ''}
          </span>
        )}

        <button
          type="button"
          onClick={() => setAboutOpen(true)}
          className="flex items-center gap-1.5 rounded-lg border border-line bg-paper-card px-2.5 py-1.5 text-xs font-medium text-ink-soft transition hover:border-brand hover:text-brand"
        >
          <Info size={14} />
          Provenance
        </button>
      </div>
    </header>
  )
}
