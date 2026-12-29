import { useState, useSyncExternalStore } from 'react'
import { ColorMenu } from './components/ColorMenu'
import { Keyboard } from './components/Keyboard'
import { KeyPicker } from './components/KeyPicker'
import { LightingTab } from './components/LightingTab'
import { MacroTab } from './components/MacroTab'
import { TesterTab } from './components/TesterTab'
import { UpdateButton } from './components/UpdateButton'
import type { Store } from './store'
import type { Updater } from './update'

const TABS = ['Keys', 'Macros', 'Lighting', 'Tester'] as const
type Tab = (typeof TABS)[number]

export function App({ store, updater }: { store: Store; updater: Updater }) {
  const state = useSyncExternalStore(store.subscribe, store.getState)
  const [tab, setTab] = useState<Tab>('Keys')
  const [slot, setSlot] = useState(0)
  const { status, board, message, busy, layer } = state
  const ready = status === 'ready' && board

  return (
    <div className="app">
      <header>
        <h1>Ember Keys</h1>
        <p className={ready ? 'device on' : 'device'}>{ready ? board.name : status === 'searching' ? 'Looking for your keyboard' : 'No keyboard connected'}</p>
        <div className="files">
          <UpdateButton updater={updater} />
          <ColorMenu />
          {ready && <>
          <button onClick={store.backup} disabled={!!busy}>Save backup</button>
          <button onClick={store.restore} disabled={!!busy}>Load backup</button>
          </>}
        </div>
      </header>

      {ready ? <>
        <nav>
          <div className="tabs" role="tablist">
            {TABS.map(t => <button key={t} role="tab" aria-selected={t === tab} onClick={() => setTab(t)}>{t}</button>)}
          </div>
          {(tab === 'Keys' || (tab === 'Lighting' && !state.lighting)) && <div className="layers" role="group" aria-label="Layer">
            <span>Layer</span>
            {state.keymap.map((_, n) => <button key={n} aria-pressed={n === layer} onClick={() => store.setLayer(n)}>{n}</button>)}
          </div>}
        </nav>
        <main inert={!!busy}>
          {tab === 'Keys' && <><Keyboard state={state} onKey={store.selectKey} /><KeyPicker state={state} onPick={store.assign} /></>}
          <div hidden={tab !== 'Macros'}><MacroTab key={JSON.stringify(state.macros)} state={state} active={tab === 'Macros'} slot={slot} setSlot={setSlot} onSave={store.saveMacros} onUnlock={store.unlockMacros} /></div>
          {tab === 'Lighting' && <LightingTab state={state} store={store} />}
          {tab === 'Tester' && <TesterTab state={state} store={store} onExit={() => setTab('Keys')} />}
        </main>
      </> : <main className="empty">
        {status === 'searching' ? <p>Reading your keyboard…</p> : status === 'unsupported' ? <>
          <h2>This keyboard isn't supported</h2><button className="primary" onClick={store.reconnect}>Try again</button>
        </> : <>
          <h2>Plug in your keyboard</h2>
          <p>It connects by itself. The keyboard needs VIA-compatible firmware. If it is already plugged in, close other keyboard apps first.</p>
          <button className="primary" onClick={store.reconnect}>Try again</button>
        </>}
      </main>}

      <footer role="status">
        {busy ?? (message && <><span className={message.kind}>{message.text}</span><button onClick={store.dismiss}>Close</button></>)}
      </footer>
    </div>
  )
}
