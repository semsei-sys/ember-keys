import type { Step } from '../core/macros'

/** Browser key names in USB key number order. */
const HID: Record<string, number> = {}
const add = (first: number, names: string) => names.split(' ').forEach((name, i) => { HID[name] = first + i })
add(0x04, [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => `Key${c}`).join(' '))
add(0x1e, 'Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Enter Escape Backspace Tab Space Minus Equal BracketLeft BracketRight Backslash')
add(0x33, 'Semicolon Quote Backquote Comma Period Slash CapsLock F1 F2 F3 F4 F5 F6 F7 F8 F9 F10 F11 F12 PrintScreen ScrollLock Pause Insert Home PageUp Delete End PageDown ArrowRight ArrowLeft ArrowDown ArrowUp')
add(0x53, 'NumLock NumpadDivide NumpadMultiply NumpadSubtract NumpadAdd NumpadEnter Numpad1 Numpad2 Numpad3 Numpad4 Numpad5 Numpad6 Numpad7 Numpad8 Numpad9 Numpad0 NumpadDecimal IntlBackslash ContextMenu')
add(0x68, 'F13 F14 F15 F16 F17 F18 F19 F20 F21 F22 F23 F24')
add(0xe0, 'ControlLeft ShiftLeft AltLeft MetaLeft ControlRight ShiftRight AltRight MetaRight')

export interface KeyMove { code: string; down: boolean }

export function recordSteps(moves: KeyMove[]): Step[] {
  const steps: Step[] = []
  const held = new Set<number>()
  const release = (code: number) => {
    held.delete(code)
    const last = steps.at(-1)
    if (last?.t === 'down' && last.code === code) steps[steps.length - 1] = { t: 'tap', code }
    else steps.push({ t: 'up', code })
  }
  for (const move of moves) {
    const code = HID[move.code]
    if (!code || held.has(code) === move.down) continue
    if (move.down) { held.add(code); steps.push({ t: 'down', code }) } else release(code)
  }
  for (const code of [...held].reverse()) release(code)
  return steps
}
