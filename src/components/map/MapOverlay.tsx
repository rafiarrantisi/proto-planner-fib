import { useAppStore } from '../../store/useAppStore'
import { SITE_TYPE_META, SITE_TYPE_ORDER } from '../../lib/domain-meta'

function Swatch({ color, shape = 'dot' }: { color: string; shape?: 'dot' | 'line' | 'dash' }) {
  if (shape === 'line')
    return <span className="inline-block h-[3px] w-4 rounded" style={{ background: color }} />
  if (shape === 'dash')
    return (
      <span
        className="inline-block h-[3px] w-4 rounded"
        style={{
          backgroundImage: `repeating-linear-gradient(90deg, ${color} 0 3px, transparent 3px 6px)`,
        }}
      />
    )
  return <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} />
}

export function MapOverlay() {
  const showConstraints = useAppStore((s) => s.showConstraints)
  const showBackbone = useAppStore((s) => s.showBackbone)
  const setShowConstraints = useAppStore((s) => s.setShowConstraints)
  const setShowBackbone = useAppStore((s) => s.setShowBackbone)

  return (
    <>
      {/* Layer toggles */}
      <div className="absolute right-3 top-3 z-[1000] flex flex-col gap-1 rounded-lg border border-line bg-paper-card p-2 text-xs shadow-floatCard">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={showConstraints}
            onChange={(e) => setShowConstraints(e.target.checked)}
          />
          Layer constraint
        </label>
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={showBackbone}
            onChange={(e) => setShowBackbone(e.target.checked)}
          />
          Jaringan backbone
        </label>
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 left-3 z-[1000] rounded-lg border border-line bg-paper-card p-3 text-[11px] shadow-floatCard">
        <div className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-ink-subtle">
          Legend
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1">
          {SITE_TYPE_ORDER.map((t) => (
            <div key={t} className="flex items-center gap-1.5">
              <Swatch color={SITE_TYPE_META[t].color} />
              {SITE_TYPE_META[t].label}
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <Swatch color="#1d4ed8" shape="line" />
            Akses baru
          </div>
          <div className="flex items-center gap-1.5">
            <Swatch color="#f97316" shape="dash" />
            Backbone reuse
          </div>
          <div className="flex items-center gap-1.5">
            <Swatch color="#b91c1c" />
            Zona hard
          </div>
          <div className="flex items-center gap-1.5">
            <Swatch color="#3b82f6" />
            Constraint soft
          </div>
        </div>
      </div>
    </>
  )
}
