import { BatchPanel } from '../panels/BatchPanel'
import { BatchMap } from '../map/BatchMap'

export function BatchView() {
  return (
    <div className="flex h-full min-h-0">
      <aside className="w-[380px] shrink-0 overflow-y-auto border-r border-line p-3 scrollbar-thin">
        <BatchPanel />
      </aside>
      <div className="min-w-0 flex-1">
        <BatchMap />
      </div>
    </div>
  )
}
