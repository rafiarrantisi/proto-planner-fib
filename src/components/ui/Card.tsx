import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

interface CardProps {
  children: ReactNode
  className?: string
}

export function Card({ children, className }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-line bg-paper-card shadow-editorial',
        className,
      )}
    >
      {children}
    </div>
  )
}

interface SectionTitleProps {
  children: ReactNode
  hint?: string
  className?: string
}

export function SectionTitle({ children, hint, className }: SectionTitleProps) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 border-b border-line pb-2', className)}>
      <h2 className="text-[12px] font-semibold tracking-tight text-ink">{children}</h2>
      {hint ? <span className="text-[11px] text-ink-subtle">{hint}</span> : null}
    </div>
  )
}
