import type { CSSProperties } from 'react'
import { describe } from '../../core/keycodes'
import { bounds } from '../../core/layout'
import type { State } from '../store'

interface Props { state: State; onKey?: (row: number, col: number) => void; tester?: boolean }

export function Keyboard({ state, onKey, tester }: Props) {
  const { keys, keymap, layer, selected, pressed, tested, board } = state
  if (!board) return null
  const { left, top, width, height } = bounds(keys)
  return (
    <div className="stage">
      <div className="board" style={{ '--cols': width, '--rows': height } as CSSProperties}>
        {keys.map(k => {
          const index = k.row * board.cols + k.col
          const { id, label } = describe(keymap[tester ? 0 : layer][index], board.protocol)
          const isSelected = !tester && selected?.row === k.row && selected.col === k.col
          const names = ['key', label.length < 3 ? 'short' : label.length > 9 ? 'long' : '', label === '▽' ? 'through' : '',
            isSelected || (tester && pressed[index]) ? 'lit' : '', tester && tested[index] ? 'tested' : '']
          return (
            <button key={`${k.row},${k.col}`} className={names.join(' ')} title={id === 'KC_TRNS' ? 'Uses the key from the layer below' : id}
              aria-label={label || 'Nothing'} aria-pressed={onKey && isSelected} tabIndex={tester ? -1 : 0} onClick={() => onKey?.(k.row, k.col)}
              style={{
                '--x': k.x - left, '--y': k.y - top, '--w': k.w, '--h': k.h,
                ...(k.r && { transform: `rotate(${k.r}deg)`, transformOrigin: `calc(var(--u) * ${k.rx - k.x}) calc(var(--u) * ${k.ry - k.y})` }),
              } as CSSProperties}>
              <span>{label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
