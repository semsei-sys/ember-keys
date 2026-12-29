import { beforeEach, expect, test } from 'vitest'
import { parseBackup, restoreBackup, takeBackup, type BoardInfo } from '../src/core/backup'
import { detectLighting } from '../src/core/lighting'
import { Via } from '../src/core/via'
import { FakeKeyboard, type FakeOptions } from './fake-keyboard'

let fake: FakeKeyboard, via: Via, board: BoardInfo
function plug(options: FakeOptions = {}) {
  fake = new FakeKeyboard(options); via = new Via(fake, 30)
  const { protocol, rows, cols, layers, macroCount, macroBytes } = fake.o
  board = { name: 'KBD67', vendorId: 0x4b42, productId: 0x1226, protocol, rows, cols, layers, macroCount, macroBytes, rgb: true }
}
beforeEach(() => { plug(); fake.setCode(3, 4, 14, 0x5f99); fake.setCode(0, 0, 1, 0x1e) })

test('no lighting control when the keyboard refuses', async () => {
  expect(await detectLighting(via, 9, true)).toBeNull()
})
test.each([['v9', 9], ['matrix', 12], ['underglow', 11]] as const)('lighting works: %s', async (lighting, protocol) => {
  plug({ lighting, protocol })
  const light = (await detectLighting(via, protocol, true))!
  expect(await light.read()).toEqual({ brightness: 120, effect: 5, speed: 128, hue: 20, sat: 200 })
  await light.set({ brightness: 9, hue: 77 })
  expect(await light.read()).toEqual({ brightness: 9, effect: 5, speed: 128, hue: 77, sat: 200 })
  await light.save()
})
test('restore brings everything back and writes only what differs', async () => {
  plug({ lighting: 'v9' }); fake.setCode(3, 4, 14, 0x5f99); fake.macros.set([0x68, 0x69])
  const keys = fake.keys.slice(), macros = fake.macros.slice(), light = JSON.stringify([...fake.light])
  const saved = parseBackup(JSON.stringify(await takeBackup(via, board)), board)
  fake.setCode(0, 0, 0, 4); fake.setCode(3, 4, 14, 5); fake.setCode(1, 2, 2, 6); fake.macros.fill(0x41, 0, 50); fake.light.set(1, [1])
  fake.writes = []
  const progress: number[] = []
  await restoreBackup(via, saved, (done, total) => progress.push(done / total))
  expect(fake.keys).toEqual(keys)
  expect(fake.macros).toEqual(macros)
  expect(JSON.stringify([...fake.light])).toBe(light)
  expect(fake.writes.filter(w => w[0] === 5).length).toBe(3)
  expect(progress.at(-1)).toBe(1)
})
test('restoring an identical backup changes nothing', async () => {
  const saved = await takeBackup(via, board)
  await restoreBackup(via, saved, () => {})
  expect(fake.changes).toEqual([])
})
test('refuses backups that do not fit, saying why', async () => {
  const good = await takeBackup(via, board)
  const reason = (change: object | string) => {
    try { parseBackup(typeof change === 'string' ? change : JSON.stringify({ ...good, ...change }), board); return 'accepted' }
    catch (e) { return (e as Error).message }
  }
  expect(reason({})).toBe('accepted')
  expect(reason('{ broken')).toMatch(/damaged/)
  expect(reason('null')).toMatch(/not an Ember Keys backup/)
  expect(reason({ app: 'other' })).toMatch(/not an Ember Keys backup/)
  expect(reason({ productId: 1 })).toMatch(/different keyboard/)
  expect(reason({ protocol: 12 })).toMatch(/firmware/)
  expect(reason({ layers: good.layers.slice(1) })).toMatch(/size/)
  expect(reason({ layers: good.layers.map(l => l.map(() => 70000)) })).toMatch(/damaged/)
  expect(reason({ macros: [1, 2] })).toMatch(/size/)
  expect(reason({ macros: good.macros.map(() => 300) })).toMatch(/damaged/)
  expect(reason({ lighting: { brightness: 'x' } })).toMatch(/damaged/)
})
test('a backup taken after an interrupted macro save can be loaded and repairs the end mark', async () => {
  fake.macros.set([0x68, 0x69]); fake.macros[384] = 0xff
  const saved = parseBackup(JSON.stringify(await takeBackup(via, board)), board)
  await restoreBackup(via, saved, () => {})
  expect([fake.macros[0], fake.macros[384]]).toEqual([0x68, 0])
})
test('a brightness limit in the keyboard is not an error', async () => {
  plug({ lighting: 'matrix', protocol: 12 })
  const light = (await detectLighting(via, 12, true))!
  fake.brightnessLimit = 120
  expect((await light.set({ brightness: 200, hue: 7 }))).toMatchObject({ brightness: 120, hue: 7 })
})
test('old firmware without color lights gets no sliders', async () => {
  plug({ lighting: 'v9' })
  expect(await detectLighting(via, 9, false)).toBeNull()
})
