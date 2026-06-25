import { useEffect } from 'react'
import { useAppStore } from './store/useAppStore'
import { Header } from './components/Header'
import { AboutModal } from './components/AboutModal'
import { InputPanel } from './components/panels/InputPanel'
import { SelectionPanel } from './components/panels/SelectionPanel'
import { CandidateDock } from './components/panels/CandidateDock'
import { SurveyMap } from './components/map/SurveyMap'
import { BatchView } from './components/views/BatchView'

function PerOrderView() {
  return (
    <div className="flex h-full min-h-0">
      <aside className="w-[380px] shrink-0 space-y-3 overflow-y-auto border-r border-line p-3 scrollbar-thin">
        <InputPanel />
        <SelectionPanel />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1">
          <SurveyMap />
        </div>
        <div className="h-[38%] min-h-0 border-t border-line bg-paper p-3">
          <CandidateDock />
        </div>
      </div>
    </div>
  )
}

export default function App() {
  const init = useAppStore((s) => s.init)
  const tab = useAppStore((s) => s.tab)
  const status = useAppStore((s) => s.status)

  useEffect(() => {
    void init()
  }, [init])

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <Header />
      <main className="min-h-0 flex-1">
        {tab === 'per-order' ? <PerOrderView /> : <BatchView />}
      </main>
      {status === 'initializing' ? (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-[1500] -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-xs font-medium text-white shadow-floatCard">
          Memuat data dan membangun engine…
        </div>
      ) : null}
      <AboutModal />
    </div>
  )
}
