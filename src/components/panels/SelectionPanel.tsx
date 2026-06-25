import { Calculator, MousePointerClick } from 'lucide-react'
import { useAppStore } from '../../store/useAppStore'
import { Card, SectionTitle } from '../ui/Card'
import { DetailedEstimate } from './DetailedEstimate'
import { SITE_TYPE_META } from '../../lib/domain-meta'
import type { NodeCandidate } from '../../types/domain'

function SelectedRow({
  role,
  candidate,
  color,
}: {
  role: string
  candidate: NodeCandidate | undefined
  color: string
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <div className="flex min-w-0 items-center gap-2">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
        <span className="shrink-0 text-[11px] uppercase tracking-wide text-ink-subtle">{role}</span>
      </div>
      {candidate ? (
        <div className="min-w-0 text-right">
          <div className="truncate text-xs font-medium text-ink-soft">{candidate.node.name}</div>
          <div className="font-mono text-[10px] text-ink-subtle">
            {candidate.node.id} · {SITE_TYPE_META[candidate.node.siteType].label}
          </div>
        </div>
      ) : (
        <span className="text-xs text-ink-subtle">belum dipilih</span>
      )}
    </div>
  )
}

export function SelectionPanel() {
  const result = useAppStore((s) => s.result)
  const hasDest = useAppStore((s) => s.aprime != null)
  const selectedSourceId = useAppStore((s) => s.selectedSourceId)
  const selectedDestId = useAppStore((s) => s.selectedDestId)
  const detailShown = useAppStore((s) => s.detailShown)
  const showDetail = useAppStore((s) => s.showDetail)

  if (!result) {
    return (
      <Card className="p-3">
        <SectionTitle>Estimasi biaya</SectionTitle>
        <p className="mt-3 text-xs leading-relaxed text-ink-subtle">
          Jalankan analisis untuk menampilkan kandidat node, lalu pilih pasangan Source dan
          Destination untuk melihat rincian biaya.
        </p>
      </Card>
    )
  }

  const source = result.sourceCandidates.find((c) => c.node.id === selectedSourceId)
  const dest = result.destCandidates.find((c) => c.node.id === selectedDestId)
  const ready = !!selectedSourceId && (!hasDest || !!selectedDestId)

  return (
    <Card className="p-3">
      <SectionTitle hint={detailShown ? 'mengikuti pilihan tabel' : 'pilih lalu hitung'}>
        Estimasi biaya
      </SectionTitle>

      <div className="mt-2 rounded-lg border border-line bg-paper-sunken/40 px-3 py-1.5">
        <SelectedRow role="Source" candidate={source} color="#1d4ed8" />
        {hasDest ? (
          <div className="border-t border-line">
            <SelectedRow role="Destination" candidate={dest} color="#7c3aed" />
          </div>
        ) : null}
      </div>

      {!detailShown ? (
        <>
          <button
            type="button"
            onClick={showDetail}
            disabled={!ready}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-md bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Calculator size={15} />
            Hitung rincian estimasi
          </button>
          <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-tight text-ink-subtle">
            <MousePointerClick size={13} className="mt-px shrink-0" />
            Klik baris pada tabel Source{hasDest ? ' dan Destination' : ''} di bawah untuk memilih
            node, lalu hitung untuk melihat perhitungan biaya end to end.
          </p>
        </>
      ) : (
        <div className="mt-3" aria-live="polite">
          <DetailedEstimate />
        </div>
      )}
    </Card>
  )
}
