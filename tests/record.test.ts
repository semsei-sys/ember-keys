import { expect, test } from 'vitest'
import { recordSteps } from '../src/renderer/record'

const down = (code: string) => ({ code, down: true }), up = (code: string) => ({ code, down: false })
test('a press and release becomes a tap, held keys stay held', () => {
  expect(recordSteps([down('KeyA'), up('KeyA')])).toEqual([{ t: 'tap', code: 4 }])
  expect(recordSteps([down('ControlLeft'), down('KeyC'), up('KeyC'), up('ControlLeft')]))
    .toEqual([{ t: 'down', code: 0xe0 }, { t: 'tap', code: 6 }, { t: 'up', code: 0xe0 }])
})
test('releases keys still held at the end, ignores unknown keys and stray releases', () => {
  expect(recordSteps([up('Enter'), down('Fn'), down('ShiftLeft')])).toEqual([{ t: 'tap', code: 0xe1 }])
  expect(recordSteps([down('ShiftLeft'), down('Digit1'), up('Digit1')]).at(-1)).toEqual({ t: 'up', code: 0xe1 })
})
