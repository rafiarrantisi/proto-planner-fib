import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { CAPACITY_META, METHOD_META, SITE_TYPE_META } from '../../lib/domain-meta'
import type { CapacityStatus, InstallMethod, SiteType } from '../../types/domain'

/**
 * Penanda status korporat: titik berwarna + label, tanpa kotak pill berat.
 * Untuk kepadatan tabel dan kesan formal.
 */
export function StatusMark({
  color,
  children,
  className,
  strong = false,
}: {
  color: string
  children: ReactNode
  className?: string
  strong?: boolean
}) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap text-xs', className)}>
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ background: color, boxShadow: strong ? `0 0 0 3px ${color}1f` : undefined }}
      />
      <span style={{ color: strong ? color : undefined }} className={strong ? 'font-medium' : 'text-ink-soft'}>
        {children}
      </span>
    </span>
  )
}

export function SiteTypeBadge({ type }: { type: SiteType }) {
  const m = SITE_TYPE_META[type]
  return <StatusMark color={m.color}>{m.label}</StatusMark>
}

export function CapacityBadge({ status }: { status: CapacityStatus }) {
  const m = CAPACITY_META[status]
  return (
    <StatusMark color={m.color} strong={status !== 'ok'}>
      {m.label}
    </StatusMark>
  )
}

export function MethodBadge({ method }: { method: InstallMethod }) {
  const m = METHOD_META[method]
  return <StatusMark color={m.color}>{m.label}</StatusMark>
}

/** Tag tipis berbingkai untuk penanda tabel (mis. terdekat / termurah). */
export function Tag({
  children,
  tone = 'neutral',
}: {
  children: ReactNode
  tone?: 'neutral' | 'positive'
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-[3px] border px-1 py-px text-[10px] font-medium uppercase tracking-wide',
        tone === 'positive'
          ? 'border-emerald-300 text-emerald-700'
          : 'border-line-strong text-ink-subtle',
      )}
    >
      {children}
    </span>
  )
}
