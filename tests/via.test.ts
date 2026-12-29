import { beforeEach, expect, test } from 'vitest'
import { Via } from '../src/core/via'
import { FakeKeyboard } from './fake-keyboard'

let fake: FakeKeyboard, via: Via
beforeEach(() => {
  fake = new FakeKeyboard()
  fake.setCode(0, 0, 0, 0x5c16); fake.setCode(1, 0, 0, 0x5c16); fake.setCode(3, 4, 14, 0x5f99)
  via = new Via(fake, 30)
})

test('reads what the keyboard is', async () => {
  expect(await via.protocol()).toBe(9)
  expect(await via.layerCount()).toBe(4)
  expect(await via.macroInfo()).toEqual({ count: 16, bytes: 385 })
})
test('reads one key and the whole keymap', async () => {
  expect(await via.getKey(0, 0, 0)).toBe(0x5c16)
  const map = await via.readKeymap(4, 5, 15)
  expect(map.map(l => l.length)).toEqual([75, 75, 75, 75])
  expect(map[1][0]).toBe(0x5c16)
  expect(map[3][74]).toBe(0x5f99)
})
test('writes a key and reads it back', async () => {
  await via.setKey(1, 4, 14, 0x00a8)
  expect(fake.writes.at(-2)!.slice(0, 6)).toEqual(new Uint8Array([5, 1, 4, 14, 0, 0xa8]))
  expect(fake.code(1, 4, 14)).toBe(0xa8)
})
test('a write that did not stick is an error', async () => {
  fake.ignoreWrites = true
  await expect(via.setKey(0, 1, 1, 4)).rejects.toMatchObject({ kind: 'mismatch' })
  await expect(via.writeMacros(new Uint8Array(385).fill(0x41, 0, 384))).rejects.toMatchObject({ kind: 'mismatch' })
})
test('macros survive a write and read', async () => {
  const data = new Uint8Array(385); data.fill(0x61, 0, 300)
  await via.writeMacros(data)
  expect(await via.readMacros(385)).toEqual(data)
})
test('refused values are null, refused commands are errors', async () => {
  expect(await via.getValue(0x80)).toBeNull()
  await expect(via.setValue([0x80], [1])).rejects.toMatchObject({ kind: 'unsupported' })
})
test('parallel calls each get their own answer', async () => {
  fake.setCode(0, 2, 3, 7)
  expect(await Promise.all([via.getKey(0, 2, 3), via.protocol(), via.getKey(0, 0, 0)])).toEqual([7, 9, 0x5c16])
})
test('unplugging fails quickly and does not block later calls', async () => {
  fake.unplug()
  await expect(via.getKey(0, 0, 0)).rejects.toMatchObject({ kind: 'timeout' })
  fake.unplugged = false
  expect(await via.protocol()).toBe(9)
})
test('ignores a late answer to another question', async () => {
  fake.onSend = () => { fake.onSend = undefined; fake.emit(new Uint8Array(32).fill(9, 1).fill(4, 0, 1)) }
  expect(await via.getKey(0, 0, 0)).toBe(0x5c16)
})
test.each([[9, 5, 15], [12, 16, 15]])('reads pressed keys, protocol %i', async (protocol, rows, cols) => {
  fake = new FakeKeyboard({ protocol, rows, cols }); via = new Via(fake, 30)
  fake.pressed.add('0,0').add(`${rows - 1},14`)
  const state = await via.matrixState(rows, cols, protocol)
  expect(state.length).toBe(rows * cols)
  expect(state.flatMap((on, i) => (on ? [i] : []))).toEqual([0, rows * cols - 1])
})
