import { X } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

interface Row {
  layer: string
  status: string
  source: string
  tone: 'real' | 'synthetic' | 'illustrative'
}

const ROWS: Row[] = [
  { layer: 'Road graph dan jalan', status: 'Nyata (derived)', source: 'OpenStreetMap', tone: 'real' },
  { layer: 'Constraint (sungai, rel, tol)', status: 'Nyata (derived)', source: 'OSM tags dan buffer', tone: 'real' },
  { layer: 'Constraint (zona terbatas)', status: 'Aproksimasi', source: 'Indikatif', tone: 'illustrative' },
  { layer: 'Backbone network dan node', status: 'Sintetis', source: 'Seeded RNG', tone: 'synthetic' },
  { layer: 'Kapasitas (spare strand, spare port)', status: 'Sintetis', source: 'Seeded RNG', tone: 'synthetic' },
  { layer: 'Tarif biaya', status: 'Ilustratif', source: 'Rasio FBA/Cartesian 2025', tone: 'illustrative' },
]

const TONE: Record<Row['tone'], string> = {
  real: 'bg-emerald-100 text-emerald-700',
  synthetic: 'bg-violet-100 text-violet-700',
  illustrative: 'bg-amber-100 text-amber-700',
}

export function AboutModal() {
  const open = useAppStore((s) => s.aboutOpen)
  const setAboutOpen = useAppStore((s) => s.setAboutOpen)
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[2000] flex items-center justify-center bg-ink/50 p-4"
      onClick={() => setAboutOpen(false)}
    >
      <div
        className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-2xl border border-line bg-paper-card p-6 shadow-floatCard"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-ink">Kejujuran data dan provenance</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Status terbuka tiap layer. Yang dibuktikan prototype ini adalah metodologi dan
              kebenaran algoritmik, bukan angka final.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAboutOpen(false)}
            className="rounded-lg border border-line p-1.5 text-ink-muted hover:bg-paper-sunken"
          >
            <X size={16} />
          </button>
        </div>

        <table className="mt-4 w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] uppercase tracking-wide text-ink-subtle">
              <th className="py-2 pr-3 font-medium">Layer</th>
              <th className="py-2 pr-3 font-medium">Status</th>
              <th className="py-2 font-medium">Sumber</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.layer} className="border-b border-line/60">
                <td className="py-2 pr-3 text-ink-soft">{r.layer}</td>
                <td className="py-2 pr-3">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[r.tone]}`}>
                    {r.status}
                  </span>
                </td>
                <td className="py-2 text-ink-muted">{r.source}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="mt-4 rounded-lg bg-paper-sunken p-3 text-xs leading-relaxed text-ink-muted">
          Posisi jujur: pipeline menerima sumber data apa pun. Begitu data jaringan dan kapasitas
          nyata operator dimasukkan, engine yang sama langsung memberi hasil nyata. Tarif biaya
          bersifat ilustratif; rasio berbasis FBA/Cartesian 2025, absolut perlu kalibrasi ke konteks
          Indonesia.
        </p>
      </div>
    </div>
  )
}
