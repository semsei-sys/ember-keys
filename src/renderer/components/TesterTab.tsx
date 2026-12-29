import { useEffect, useRef } from 'react'
import type { State, Store } from '../store'
import { Keyboard } from './Keyboard'

export function TesterTab({ state, store, onExit }: { state: State; store: Store; onExit: () => void }) {
  const exit = useRef(onExit)
  exit.current = onExit
  useEffect(() => {
    if (!state.canTest) return
    let last = ''
    // Keys pressed for testing must not click buttons or scroll.
    const block = (e: KeyboardEvent) => {
      e.preventDefault()
      if (e.repeat) return
      if (e.code === 'Escape' && last === 'Escape') exit.current()
      last = e.code
    }
    addEventListener('keydown', block, true)
    store.startTester()
    return () => { removeEventListener('keydown', block, true); store.stopTester() }
  }, [store, state.canTest])
  if (!state.canTest) return <p className="notice">This keyboard's firmware can't report all of its keys, so the tester isn't available for it.</p>
  const count = state.keys.filter(k => state.tested[k.row * state.board!.cols + k.col]).length
  return <>
    <Keyboard state={state} tester />
    <div className="row tester">
      <p>Press every key once. {count} of {state.keys.length} work. Press Esc twice to leave.</p>
      <button onClick={store.startTester}>Start over</button>
    </div>
  </>
}
