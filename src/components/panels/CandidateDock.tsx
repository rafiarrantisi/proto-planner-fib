import { useAppStore } from '../../store/useAppStore'
import { CandidateTable } from './CandidateTable'

export function CandidateDock() {
  const result = useAppStore((s) => s.result)
  const hasDest = useAppStore((s) => s.aprime != null)
  const selectedSourceId = useAppStore((s) => s.selectedSourceId)
  const selectedDestId = useAppStore((s) => s.selectedDestId)
  const selectSource = useAppStore((s) => s.selectSource)
  const selectDest = useAppStore((s) => s.selectDest)

  if (!result) {
    return (
      <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-line bg-paper-card/60 text-xs text-ink-subtle">
        Jalankan analisis untuk menampilkan kandidat node.
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 gap-3">
      <CandidateTable
        title="Source Node"
        subtitle="kandidat dekat titik A"
        candidates={result.sourceCandidates}
        selectedId={selectedSourceId}
        onSelect={selectSource}
        cheapestNotNearest={result.cheapestIsNotNearestSource}
        accent="#1d4ed8"
      />
      {hasDest ? (
        <CandidateTable
          title="Destination Node"
          subtitle="kandidat dekat titik A’"
          candidates={result.destCandidates}
          selectedId={selectedDestId}
          onSelect={selectDest}
          cheapestNotNearest={result.cheapestIsNotNearestDest}
          accent="#7c3aed"
        />
      ) : (
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line bg-paper-card/60 px-4 text-center text-xs text-ink-subtle">
          Tambahkan titik A’ untuk evaluasi pasangan Source dan Destination.
        </div>
      )}
    </div>
  )
}
