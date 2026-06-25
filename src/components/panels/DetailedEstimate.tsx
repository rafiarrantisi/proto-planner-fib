import { CornerUpRight, Ban } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { CapacityBadge } from '../ui/Badge'
import { EstimateBar } from './EstimateBar'
import { METHOD_META } from '../../lib/domain-meta'
import { formatIdr, formatIdrShort, formatPct } from '../../lib/format'
import {
  ACCESS_RATE_PER_M,
  BACKBONE_REUSE_PER_M,
  NAIVE_FLAT_PER_M,
  RATE_DISCLAIMER,
} from '../../config/rates'
import type { InstallMethod, RoutedPath } from '../../types/domain'

function LineItem({
  label,
  detail,
  value,
  bold,
  muted,
}: {
  label: string
  detail?: string
  value: string
  bold?: boolean
  muted?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-2 py-0.5">
      <div className="min-w-0 truncate">
        <span className={bold ? 'text-xs font-semibold text-ink' : 'text-xs text-ink-soft'}>
          {label}
        </span>
        {detail ? <span className="ml-1.5 text-[11px] text-ink-subtle">{detail}</span> : null}
      </div>
      <span
        className={
          'tnum shrink-0 text-xs ' +
          (bold ? 'font-semibold text-ink' : muted ? 'text-ink-subtle' : 'text-ink-soft')
        }
      >
        {value}
      </span>
    </div>
  )
}

/** Rincian per metode untuk satu segmen akses, beserta perhitungan rate x meter. */
function AccessMath({ path }: { path: RoutedPath }) {
  const b = path.methodBreakdown
  const rows = (
    [
      { k: 'aerial', m: b.aerialM },
      { k: 'underground', m: b.undergroundM },
      { k: 'boring', m: b.boringM },
    ] as Array<{ k: InstallMethod; m: number }>
  ).filter((r) => r.m > 0.5)
  const base = rows.reduce((s, r) => s + r.m * ACCESS_RATE_PER_M[r.k], 0)
  const adjustment = path.totalCostIdr - base
  return (
    <div className="mt-1 rounded-md bg-paper-sunken/60 px-2.5 py-1.5">
      {rows.map((r) => (
        <LineItem
          key={r.k}
          label={METHOD_META[r.k].label}
          detail={`${Math.round(r.m).toLocaleString('id-ID')} m × ${formatIdrShort(ACCESS_RATE_PER_M[r.k])}/m`}
          value={formatIdr(r.m * ACCESS_RATE_PER_M[r.k])}
          muted
        />
      ))}
      {adjustment > 1 ? (
        <LineItem
          label="Penyesuaian constraint soft"
          detail="pengali biaya kendala"
          value={'+ ' + formatIdr(adjustment)}
          muted
        />
      ) : null}
      <div className="mt-1 border-t border-line pt-1">
        <LineItem label="Subtotal segmen" value={formatIdr(path.totalCostIdr)} bold />
      </div>
    </div>
  )
}

export function DetailedEstimate() {
  const pair = useAppStore((s) => s.selectedPair)
  const result = useAppStore((s) => s.result)
  const hasDest = useAppStore((s) => s.aprime != null)

  if (!pair || !result) return null
  const naive = result.estimate.naive
  const segmentedTotal = pair.totalCostIdr
  const saving = Number.isFinite(segmentedTotal) ? naive.totalCostIdr - segmentedTotal : 0
  const savingPct = naive.totalCostIdr > 0 ? (saving / naive.totalCostIdr) * 100 : 0

  return (
    <div className="space-y-3">
      {pair.flags.noValidPath ? (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
          <Ban size={14} /> Pasangan ini tidak memiliki jalur valid (terhalang hard-block).
        </div>
      ) : null}

      {/* Rincian perhitungan */}
      <section>
        <h3 className="text-[12px] font-semibold tracking-tight text-ink">Rincian perhitungan</h3>
        <p className="mt-0.5 text-[11px] text-ink-subtle">
          Total biaya dirakit dari tiga segmen, masing-masing dihitung per metode konstruksi.
        </p>

        <div className="mt-2 space-y-2">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-brand">1 · Akses A ke Source</span>
              <span className="font-mono text-[10px] text-ink-subtle">{pair.sourceId}</span>
            </div>
            <AccessMath path={pair.accessSource} />
            {pair.accessSource.flags.reroutedAroundConstraint ? (
              <p className="mt-1 flex items-center gap-1 text-[10px] text-amber-700">
                <CornerUpRight size={11} /> rute memutar hindari hard-block, detour{' '}
                {pair.accessSource.detourRatio.toFixed(2)}×
              </p>
            ) : null}
          </div>

          {hasDest && pair.backbone.lengthM > 0 ? (
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-orange-600">
                  2 · Backbone reuse Source ke Destination
                </span>
              </div>
              <div className="mt-1 rounded-md bg-paper-sunken/60 px-2.5 py-1.5">
                <LineItem
                  label="Reuse spare strand"
                  detail={`${Math.round(pair.backbone.lengthM).toLocaleString('id-ID')} m × ${formatIdrShort(BACKBONE_REUSE_PER_M)}/m`}
                  value={formatIdr(pair.backbone.reuseCostIdr)}
                  muted
                />
                <div className="mt-1 flex items-center justify-between border-t border-line pt-1">
                  <span className="text-[11px] text-ink-subtle">
                    spare strand minimum: {pair.backbone.minSpareStrands}
                  </span>
                  <CapacityBadge status={pair.backbone.capacityStatus} />
                </div>
              </div>
            </div>
          ) : null}

          {hasDest ? (
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-brand">3 · Akses Destination ke A’</span>
                <span className="font-mono text-[10px] text-ink-subtle">{pair.destId}</span>
              </div>
              <AccessMath path={pair.accessDest} />
            </div>
          ) : null}
        </div>

        <div className="mt-2 flex items-baseline justify-between rounded-md bg-ink px-3 py-2 text-white">
          <span className="text-xs font-medium">Total E2E tersegmentasi</span>
          <span className="tnum text-base font-bold">{formatIdrShort(segmentedTotal)}</span>
        </div>
        <div className="mt-1 flex items-center justify-between px-1">
          <span className="text-[11px] text-ink-subtle">Status kapasitas pasangan</span>
          <CapacityBadge status={pair.capacityStatus} />
        </div>
      </section>

      {/* Perbandingan naive */}
      <section>
        <h3 className="text-[12px] font-semibold tracking-tight text-ink">
          Pembanding estimasi naive
        </h3>
        <div className="mt-1 rounded-md bg-paper-sunken/60 px-2.5 py-1.5">
          <LineItem
            label="Bangun baru penuh"
            detail={`${Math.round(naive.lengthM).toLocaleString('id-ID')} m × ${formatIdrShort(NAIVE_FLAT_PER_M)}/m`}
            value={formatIdr(naive.totalCostIdr)}
            muted
          />
          <p className="mt-0.5 text-[10px] text-ink-subtle">
            Rute langsung A ke A’ dengan tarif flat, mengabaikan infrastruktur existing.
          </p>
        </div>

        <div className="mt-3">
          <EstimateBar
            naive={naive.totalCostIdr}
            segmented={segmentedTotal}
            labelA="Naive"
            labelB="Tersegmentasi"
          />
        </div>

        {saving > 0 ? (
          <div className="mt-2 flex items-baseline justify-between rounded-md bg-emerald-600 px-3 py-2 text-white">
            <span className="text-xs font-medium">Penghematan</span>
            <span className="tnum text-sm font-bold">
              {formatIdr(saving)} ({formatPct(savingPct)})
            </span>
          </div>
        ) : null}
      </section>

      <p className="text-[10px] leading-tight text-ink-subtle">{RATE_DISCLAIMER}</p>
    </div>
  )
}
