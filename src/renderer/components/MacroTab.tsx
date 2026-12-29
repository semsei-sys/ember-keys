import { useEffect, useRef, useState } from 'react'
import { describe } from '../../core/keycodes'
import { hasDelays, macroSize, type Step } from '../../core/macros'
import { recordSteps, type KeyMove } from '../record'
import type { State } from '../store'

interface Props { state: State; active: boolean; slot: number; setSlot: (n: number) => void; onUnlock: () => void; onSave: (m: Step[][]) => Promise<boolean> }

export function MacroTab({ state, active, slot, setSlot, onSave, onUnlock }: Props) {
  const { protocol, macroBytes } = state.board!
  const [draft, setDraft] = useState(state.macros)
  const [text, setText] = useState('')
  const [pause, setPause] = useState(100)
  const [recording, setRecording] = useState(false)
  const moves = useRef<KeyMove[]>([])

  const steps = draft[slot] ?? []
  const setSteps = (next: Step[]) => setDraft(draft.with(slot, next))
  const show = (s: Step) => {
    if (s.t === 'text') return `“${s.text}”`
    if (s.t === 'delay') return `Wait ${s.ms} ms`
    return `${{ tap: 'Press', down: 'Hold', up: 'Release' }[s.t]} ${describe(s.code, protocol).label}`
  }
  // Text that can't be stored is reported on save; here it only must not break the size bar.
  let used: number | null = null
  try { used = macroSize(draft, protocol) } catch { /* shown on save */ }
  const changed = JSON.stringify(draft) !== JSON.stringify(state.macros)

  const stop = () => {
    while (moves.current.at(-1)?.code === 'Escape') moves.current.pop() // Esc twice is how recording ends
    setSteps([...steps, ...recordSteps(moves.current)])
    setRecording(false)
  }
  useEffect(() => {
    if (!recording) return
    if (!active) return setRecording(false)
    moves.current = []
    const listen = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopPropagation()
      if (e.repeat) return
      moves.current.push({ code: e.code, down: e.type === 'keydown' })
      if (moves.current.slice(-4).map(m => m.code + m.down).join() === 'Escapetrue,Escapefalse,Escapetrue,Escapefalse') stop()
    }
    addEventListener('keydown', listen, true); addEventListener('keyup', listen, true)
    return () => { removeEventListener('keydown', listen, true); removeEventListener('keyup', listen, true) }
  }, [recording, active])

  if (!draft.length) return <p className="hint">This keyboard has no memory for macros.</p>
  if (state.macrosLocked) return (
    <div className="notice">
      <h2>These macros can't be edited safely</h2>
      <p>The keyboard's macro memory holds something Ember Keys can't read. Saving here would erase it. A backup is made first if you continue.</p>
      <button onClick={onUnlock}>Replace them with empty macros</button>
    </div>
  )
  return (
    <div className="macros">
      <div className="slots">
        {draft.map((m, n) => (
          <button key={n} aria-pressed={n === slot} disabled={recording} onClick={() => setSlot(n)}>
            <b>Macro {n + 1}</b><span>{m.length ? m.map(show).join(', ') : 'Empty'}</span>
          </button>
        ))}
      </div>
      <section>
        <h2>Macro {slot + 1}</h2>
        <ol className="steps">
          {steps.map((s, i) => <li key={i}>{show(s)}<button aria-label={`Remove ${show(s)}`} onClick={() => setSteps(steps.filter((_, n) => n !== i))}>×</button></li>)}
          {!steps.length && <li className="hint">Type some text or record keys to fill this macro.</li>}
        </ol>
        <form onSubmit={e => { e.preventDefault(); if (text) { setSteps([...steps, { t: 'text', text }]); setText('') } }}>
          <input value={text} onChange={e => setText(e.target.value)} placeholder="Text to type" aria-label="Text to type" disabled={recording} />
          <button disabled={!text || recording}>Add text</button>
        </form>
        <p className="hint">Text comes out as on a US keyboard. If Windows uses another layout, some characters differ.</p>
        <div className="row">
          <button type="button" aria-pressed={recording} onClick={() => (recording ? stop() : setRecording(true))}>{recording ? 'Stop recording' : 'Record keys'}</button>
          {recording && <span className="hint">Press Esc twice to stop.</span>}
          {hasDelays(protocol) && <>
            <input type="number" min={1} max={9999} value={pause} aria-label="Pause in milliseconds" onChange={e => setPause(Math.min(9999, Math.max(1, Math.round(+e.target.value) || 1)))} />
            <button type="button" onClick={() => setSteps([...steps, { t: 'delay', ms: pause }])}>Add pause</button>
          </>}
          <button type="button" disabled={!steps.length || recording} onClick={() => setSteps([])}>Clear</button>
        </div>
        <div className="row save">
          <label>{used ?? '?'} of {macroBytes} bytes used <progress max={macroBytes} value={used ?? 0} /></label>
          <button type="button" className="primary" disabled={!changed || recording} onClick={() => onSave(draft)}>Save macros</button>
        </div>
        <p className="hint">To use it, open Keys, click a key and choose Macro {slot + 1} under Macros.</p>
      </section>
    </div>
  )
}
