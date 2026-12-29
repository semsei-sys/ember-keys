import { ViaError } from './transport'
import type { Via } from './via'

export interface Lighting { brightness: number; effect: number; speed: number; hue: number; sat: number }
export interface LightingControl {
  read(): Promise<Lighting>
  /** Returns what the keyboard really uses now: it may lower the brightness to its own limit. */
  set(change: Partial<Lighting>): Promise<Lighting>
  /** Keeps the current lighting after unplugging. */
  save(): Promise<void>
}

/** Ids in the order brightness, effect, speed, color. Channels: 3 = key lights, 2 = underglow. */
const places = (protocol: number) => protocol >= 11
  ? [3, 2].map(channel => ({ channel, ids: [1, 2, 3, 4].map(v => [channel, v]) }))
  : [{ channel: undefined, ids: [0x80, 0x81, 0x82, 0x83].map(v => [v]) }]

export async function detectLighting(via: Via, protocol: number, rgb: boolean): Promise<LightingControl | null> {
  if (protocol < 11 && !rgb) return null
  for (const { channel, ids } of places(protocol)) {
    if (!(await via.getValue(...ids[0]))) continue
    const value = async (i: number) => (await via.getValue(...ids[i])) ?? new Uint8Array(2)
    const read = async (): Promise<Lighting> => {
      const [b, e, s, c] = [await value(0), await value(1), await value(2), await value(3)]
      return { brightness: b[0], effect: e[0], speed: s[0], hue: c[0], sat: c[1] }
    }
    return {
      read,
      async set(change) {
        const next = { ...(await read()), ...change }
        if (change.brightness !== undefined) await via.setValue(ids[0], [next.brightness])
        if (change.effect !== undefined) await via.setValue(ids[1], [next.effect])
        if (change.speed !== undefined) await via.setValue(ids[2], [next.speed])
        if (change.hue !== undefined || change.sat !== undefined) await via.setValue(ids[3], [next.hue, next.sat])
        const now = await read()
        if ((Object.keys(change) as (keyof Lighting)[]).some(k => k !== 'brightness' && now[k] !== next[k]))
          throw new ViaError('mismatch', 'The keyboard did not keep this lighting')
        return now
      },
      save: () => via.saveValues(channel),
    }
  }
  return null
}
