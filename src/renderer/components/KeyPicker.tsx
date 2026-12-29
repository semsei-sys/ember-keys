import { useMemo, useRef, useState } from 'react'
import { GROUPS, keycodesFor, withMods, type Group, type KeyInfo } from '../../core/keycodes'
import type { State } from '../store'

const MODS = [[1, 'Ctrl'], [2, 'Shift'], [4, 'Alt'], [8, 'Win']] as const

export function KeyPicker({ state, onPick, only }: { state: State; onPick: (code: number) => void; only?: Group }) {
  const { protocol, layers, macroCount } = state.board!
  const all = useMemo(() => keycodesFor(protocol, layers, macroCount), [protocol, layers, macroCount])
  const [group, setGroup] = useState<Group>(only ?? 'Basic')
  const [mods, setMods] = useState(0)
  const [search, setSearch] = useState('')
  const [asking, setAsking] = useState<KeyInfo | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  const words = search.trim().toLowerCase()
  const shown = all.filter(k => words ? k.label.toLowerCase().includes(words) || k.id.toLowerCase().includes(words) : k.group === group)
  const pick = (k: KeyInfo) => {
    if (k.dangerous) { setAsking(k); dialog.current!.showModal() } else onPick(withMods(k.code, mods))
  }
  return (
    <section className="picker" aria-label="Key functions">
      <div className="picker-bar">
        {!only && <div className="groups">
          {GROUPS.map(g => <button key={g} aria-pressed={!words && g === group} onClick={() => { setGroup(g); setSearch('') }}>{g}</button>)}
        </div>}
        {!only && <div className="mods" role="group" aria-label="Combine with">
          <span>Combine with</span>
          {MODS.map(([bit, name]) => <button key={bit} aria-pressed={(mods & bit) > 0} onClick={() => setMods(mods ^ bit)}>{name}</button>)}
        </div>}
        {!only && <input type="search" placeholder="Search" aria-label="Search functions" value={search} onChange={e => setSearch(e.target.value)} />}
      </div>
      {!state.selected && <p className="hint">Click a key on the keyboard above, then choose what it should do.</p>}
      <div className="choices">
        {shown.map(k => (
          <button key={k.code} title={k.id} disabled={!state.selected} onClick={() => pick(k)}>
            {k.id === 'KC_NO' ? 'Nothing' : k.id === 'KC_TRNS' ? 'Same as layer below' : k.label}
          </button>
        ))}
        {!shown.length && <p className="hint">No function matches “{search}”.</p>}
      </div>
      <dialog ref={dialog} onClose={() => setAsking(null)}>
        <h2>{asking?.label}</h2>
        <p>{asking?.id === 'RESET'
          ? 'This key puts the keyboard into firmware update mode. It stops typing until you replug it. Use it anyway?'
          : 'Pressing this key erases every setting on the keyboard. Use it anyway?'}</p>
        <button onClick={() => dialog.current!.close()} autoFocus>Cancel</button>
        <button className="primary" onClick={() => { onPick(asking!.code); dialog.current!.close() }}>Use this key</button>
      </dialog>
    </section>
  )
}
