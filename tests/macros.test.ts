import { expect, test } from 'vitest'
import { decodeMacros, encodeMacros, macrosIntact, macroSize, type Step } from '../src/core/macros'

const old: Step[][] = [[{ t: 'text', text: 'hi' }, { t: 'tap', code: 0x28 }], []]
test('protocol 9 bytes', () => {
  const bytes = encodeMacros(old, 8, 9)
  expect([...bytes]).toEqual([0x68, 0x69, 1, 0x28, 0, 0, 0, 0])
  expect(decodeMacros(bytes, 2, 9)).toEqual(old)
})
test('protocol 11 bytes', () => {
  const wait: Step[][] = [[{ t: 'delay', ms: 50 }]]
  expect([...encodeMacros(wait, 6, 11)]).toEqual([1, 4, 0x35, 0x30, 0x7c, 0])
  const mixed: Step[][] = [[{ t: 'down', code: 0xe0 }, { t: 'tap', code: 6 }, { t: 'up', code: 0xe0 }, { t: 'delay', ms: 1200 }, { t: 'text', text: 'ok\n' }], [], [{ t: 'text', text: 'x' }]]
  expect(decodeMacros(encodeMacros(mixed, 100, 11), 3, 11)).toEqual(mixed)
})
test('always gives one entry per macro slot', () => {
  expect(decodeMacros(new Uint8Array(10), 16, 9).length).toBe(16)
})
test('refuses what the keyboard cannot store', () => {
  const kind = (steps: Step[], capacity: number, protocol: number) => {
    try { encodeMacros([steps], capacity, protocol); return 'ok' } catch (e) { return (e as { kind: string }).kind }
  }
  expect(kind([{ t: 'delay', ms: 5 }], 99, 9)).toBe('no-delay')
  expect(kind([{ t: 'text', text: 'ü' }], 99, 9)).toBe('bad-text')
  expect(kind([{ t: 'text', text: 'a'.repeat(385) }], 385, 9)).toBe('too-long')
  expect(kind([{ t: 'text', text: 'a'.repeat(384) }], 385, 9)).toBe('ok')
})
test('size counts the end mark of each macro', () => expect(macroSize(old, 9)).toBe(6))
test('notices macro memory it cannot read without loss', () => {
  const ok = (bytes: number[], count: number, protocol: number) => macrosIntact(Uint8Array.from(bytes), count, protocol)
  expect(ok([0x68, 0, 0, 0], 2, 9)).toBe(true)
  expect(ok([0x68, 0, 0, 0xff], 2, 9)).toBe(true) // interrupted save, free space only
  expect(ok([1, 5, 65, 0, 0, 0], 2, 11)).toBe(false) // unknown action
  expect(ok([1, 4, 0x35, 0, 0x68, 0, 0], 2, 11)).toBe(false) // pause without end
  expect(ok([0x68, 0x69], 1, 9)).toBe(false) // no end mark
  expect(ok([0xff, 0xff, 0xff], 2, 9)).toBe(false)
})
