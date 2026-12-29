import { useState } from 'react'
import { windowTheme } from '../native'
import { applyTheme, readTheme, themeColors, THEMES, type Theme } from '../theme'

const PARTS = [['ground', 'Background'], ['cap', 'Keys'], ['accent', 'Highlight']] as const

export function ColorMenu() {
  const [theme, setTheme] = useState(() => readTheme(localStorage.getItem('theme')))
  const choose = (t: Theme) => {
    setTheme(t)
    localStorage.setItem('theme', JSON.stringify(t))
    windowTheme(applyTheme(t))
  }
  return <>
    <button popoverTarget="colors">Colors</button>
    <div popover="auto" id="colors">
      <h2>Colors</h2>
      <div className="themes">
        {THEMES.map(t => (
          <button key={t.name} aria-pressed={t.name === theme.name} onClick={() => choose(t)}>
            <span className="swatches" aria-hidden>{PARTS.map(([part]) => <i key={part} style={{ background: t[part] }} />)}</span>{t.name}
          </button>
        ))}
      </div>
      <h2>Your own</h2>
      {PARTS.map(([part, label]) => (
        <label key={part}>{label}
          <input type="color" value={theme[part]} onChange={e => choose({ ground: theme.ground, cap: theme.cap, accent: theme.accent, [part]: e.target.value })} />
        </label>
      ))}
      {!themeColors(theme).readable && <p>Text is hard to read with these colors. Make the background and keys both dark or both light.</p>}
    </div>
  </>
}
