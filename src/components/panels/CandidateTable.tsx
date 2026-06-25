import { useMemo } from 'react'
import { AlertTriangle, Ban } from 'lucide-react'
import type { NodeCandidate } from '../../types/domain'
import { SITE_TYPE_META } from '../../lib/domain-meta'
import { CapacityBadge, Tag } from '../ui/Badge'
import { formatDist, formatIdrShort } from '../../lib/format'
import { cn } from '../../lib/cn'

interface CandidateTableProps {
  title: string
  subtitle: string
  candidates: NodeCandidate[]
  selectedId: string | null
  onSelect: (id: string) => void
  cheapestNotNearest: boolean
  accent: string
}

export function CandidateTable({
  title,
  subtitle,
  candidates,
  selectedId,
  onSelect,
  cheapestNotNearest,
  accent,
}: CandidateTableProps) {
  const sorted = useMemo(
    () => [...candidates].sort((a, b) => a.e2eCostIdr - b.e2eCostIdr),
    [candidates],
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-line bg-paper-card shadow-editorial">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: accent }} />
            <h3 className="truncate text-xs font-semibold text-ink-soft">{title}</h3>
          </div>
          <p className="truncate text-[10px] text-ink-subtle">{subtitle}</p>
        </div>
        {cheapestNotNearest ? (
          <span className="flex shrink-0 items-center gap-1 rounded-[3px] border border-amber-300 px-1.5 py-px text-[10px] font-medium text-amber-700">
            <AlertTriangle size={11} className="shrink-0" />
            Termurah bukan terdekat
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-auto scrollbar-thin">
        {sorted.length === 0 ? (
          <p className="p-4 text-center text-xs text-ink-subtle">
            Tidak ada kandidat dalam radius.
          </p>
        ) : (
          <table className="w-full border-collapse text-left text-[11px]">
            <thead className="sticky top-0 bg-paper-sunken text-[10px] uppercase tracking-wide text-ink-subtle">
              <tr>
                <th className="px-2 py-1.5 font-medium">Site</th>
                <th className="px-2 py-1.5 text-right font-medium">Air</th>
                <th className="px-2 py-1.5 text-right font-medium">Route</th>
                <th className="px-2 py-1.5 text-right font-medium">Biaya E2E</th>
                <th className="px-2 py-1.5 font-medium">Kapasitas</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((c) => {
                const meta = SITE_TYPE_META[c.node.siteType]
                const selected = c.node.id === selectedId
                const reachable = Number.isFinite(c.e2eCostIdr)
                return (
                  <tr
                    key={c.node.id}
                    onClick={() => onSelect(c.node.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onSelect(c.node.id)
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-pressed={selected}
                    className={cn(
                      'cursor-pointer border-b border-line/60 transition hover:bg-paper-sunken/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand',
                      selected && 'bg-brand-soft/60',
                    )}
                  >
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: meta.color }}
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-ink-soft">{c.node.name}</div>
                          <div className="font-mono text-[9px] text-ink-subtle">
                            {c.node.id} · {meta.label}
                          </div>
                        </div>
                      </div>
                      <div className="mt-1 flex gap-1">
                        {c.isNearest ? <Tag>terdekat</Tag> : null}
                        {c.isCheapest ? <Tag tone="positive">termurah</Tag> : null}
                      </div>
                    </td>
                    <td className="tnum px-2 py-1.5 text-right text-ink-muted">
                      {formatDist(c.airDistanceM)}
                    </td>
                    <td className="tnum px-2 py-1.5 text-right text-ink-muted">
                      {formatDist(c.routeDistanceM)}
                    </td>
                    <td
                      className={cn(
                        'tnum px-2 py-1.5 text-right font-semibold',
                        !reachable ? 'text-constraint-hard' : c.isCheapest ? 'text-emerald-700' : 'text-ink',
                      )}
                    >
                      {reachable ? (
                        formatIdrShort(c.e2eCostIdr)
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium">
                          <Ban size={11} /> Tak terjangkau
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      {reachable ? (
                        <CapacityBadge status={c.capacityStatus} />
                      ) : (
                        <span className="text-[10px] text-ink-subtle">-</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
