import type { Lighting } from '../../core/lighting'
import type { State, Store } from '../store'
import { Keyboard } from './Keyboard'
import { KeyPicker } from './KeyPicker'

const SLIDERS: [keyof Lighting, string][] = [['brightness', 'Brightness'], ['speed', 'Effect speed'], ['hue', 'Color'], ['sat', 'Saturation']]

export function LightingTab({ state, store }: { state: State; store: Store }) {
  const light = state.lighting
  if (!light) return <>
    <p className="notice">This keyboard's firmware doesn't allow live lighting control. Put these functions on keys instead:</p>
    <Keyboard state={state} onKey={store.selectKey} />
    <KeyPicker state={state} onPick={store.assign} only="Lighting" />
  </>
  return (
    <section className="lighting">
      {SLIDERS.map(([name, text]) => (
        <label key={name}>{text}
          <input type="range" className={name} min={0} max={255} value={light[name]} onChange={e => store.setLighting({ [name]: +e.target.value })} />
        </label>
      ))}
      <label>Effect number
        <input type="number" min={0} max={255} value={light.effect} onChange={e => store.setLighting({ effect: Math.min(255, Math.max(0, Math.round(+e.target.value) || 0)) })} />
      </label>
      <div className="swatch" style={{ background: `hsl(${(light.hue / 255) * 360} ${(light.sat / 255) * 100}% 50%)` }} aria-hidden />
    </section>
  )
}
