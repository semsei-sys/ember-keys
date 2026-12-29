export type Step =
  | { t: 'text'; text: string }
  | { t: 'tap' | 'down' | 'up'; code: number }
  | { t: 'delay'; ms: number }

export class MacroError extends Error {
  constructor(public kind: 'too-long' | 'no-delay' | 'bad-text', message: string) { super(message) }
}

const ACTIONS = { tap: 1, down: 2, up: 3 } as const
const NAMES = [, 'tap', 'down', 'up'] as const
const DELAY = 4, DELAY_END = 0x7c

/** Protocol 11 puts an extra 1 in front of every action and adds delays. */
export const hasDelays = (protocol: number) => protocol >= 11

function encodeStep(step: Step, protocol: number): number[] {
  const prefix = hasDelays(protocol) ? [1] : []
  if (step.t === 'text') {
    if (!/^[\x20-\x7e\t\n]*$/.test(step.text))
      throw new MacroError('bad-text', 'Macros can only type plain letters, numbers and symbols, not characters like ü or €')
    return [...step.text].map(c => c.charCodeAt(0))
  }
  if (step.t === 'delay') {
    if (!hasDelays(protocol)) throw new MacroError('no-delay', "This keyboard's firmware can't pause inside macros")
    return [...prefix, DELAY, ...[...String(Math.round(step.ms))].map(c => c.charCodeAt(0)), DELAY_END]
  }
  if (step.code < 4 || step.code > 255) throw new MacroError('bad-text', 'This key cannot be used in a macro')
  return [...prefix, ACTIONS[step.t], step.code]
}

const encodeAll = (macros: Step[][], protocol: number) =>
  macros.flatMap(steps => [...steps.flatMap(s => encodeStep(s, protocol)), 0])

export const macroSize = (macros: Step[][], protocol: number) => encodeAll(macros, protocol).length

export function encodeMacros(macros: Step[][], capacity: number, protocol: number): Uint8Array {
  const bytes = encodeAll(macros, protocol)
  if (bytes.length > capacity)
    throw new MacroError('too-long', `Your macros need ${bytes.length} of ${capacity} bytes. Shorten one to save.`)
  const out = new Uint8Array(capacity)
  out.set(bytes)
  return out
}

export function decodeMacros(bytes: Uint8Array, count: number, protocol: number): Step[][] {
  const macros: Step[][] = []
  let steps: Step[] = []
  for (let i = 0; i < bytes.length && macros.length < count; i++) {
    let b = bytes[i]
    if (b === 0) { macros.push(steps); steps = []; continue }
    const isAction = hasDelays(protocol) ? b === 1 : b <= 3
    if (!isAction) {
      const last = steps.at(-1)
      if (last?.t === 'text') last.text += String.fromCharCode(b)
      else steps.push({ t: 'text', text: String.fromCharCode(b) })
      continue
    }
    if (hasDelays(protocol)) b = bytes[++i]
    if (b === DELAY) {
      let digits = ''
      while (++i < bytes.length && bytes[i] !== DELAY_END) digits += String.fromCharCode(bytes[i])
      steps.push({ t: 'delay', ms: Number(digits) || 0 })
    } else {
      const t = NAMES[b]
      if (t) steps.push({ t, code: bytes[++i] })
    }
  }
  while (macros.length < count) macros.push([])
  return macros
}

/** Whether decoding and saving these bytes again would keep every macro as it is. */
export function macrosIntact(bytes: Uint8Array, count: number, protocol: number) {
  try {
    const again = encodeAll(decodeMacros(bytes, count, protocol), protocol)
    return again.length <= bytes.length && again.every((b, i) => b === bytes[i])
  } catch { return false }
}
