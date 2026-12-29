import { readFileSync } from 'node:fs'
import { beforeEach, expect, test, vi } from 'vitest'
import type { Backup } from '../src/core/backup'
import { createStore, type Files, type Store } from '../src/renderer/store'
import { FakeKeyboard, type FakeOptions } from './fake-keyboard'

let fake: FakeKeyboard, store: Store, files: { [K in keyof Files]: ReturnType<typeof vi.fn<Files[K]>> }
function setup(options: FakeOptions = {}) {
  fake = new FakeKeyboard(options)
  fake.setCode(0, 0, 0, 0x5c16)
  files = {
    definition: vi.fn(async (p: string) => { try { return { ...JSON.parse(readFileSync(`resources/definitions/${p}`, 'utf8')), rgb: true } } catch { return null } }),
    ensureAutoBackup: vi.fn(async () => 'auto.json'),
    saveBackup: vi.fn(async () => 'mine.json'),
    openBackup: vi.fn(async () => null),
  }
  store = createStore({ connect: async () => ({ transport: fake, vendorId: 0x4b42, productId: 0x1226, name: 'kbd' }), files, timeoutMs: 30 })
}
const s = () => store.getState()
beforeEach(() => setup())

test('connects and shows the current keys', async () => {
  await store.reconnect()
  expect(s().status).toBe('ready')
  expect(s().keymap.length).toBe(4)
  expect(s().keymap[0][0]).toBe(0x5c16)
  expect(s().keys.length).toBeGreaterThan(60)
  expect(fake.changes).toEqual([])
})
test('no keyboard: says so', async () => {
  store = createStore({ connect: async () => null, files, timeoutMs: 30 })
  await store.reconnect()
  expect(s().status).toBe('disconnected')
})
test.each([[8], [13]])('protocol %i is unsupported and never written to', async protocol => {
  setup({ protocol }); await store.reconnect()
  expect(s().status).toBe('unsupported')
  store.selectKey(0, 0); await store.assign(4)
  expect(fake.changes).toEqual([])
})
test('a keyboard without a layout is unsupported', async () => {
  files.definition.mockResolvedValue(null); await store.reconnect()
  expect(s().status).toBe('unsupported')
})
test('backs up the original before the first change, once', async () => {
  await store.reconnect()
  files.ensureAutoBackup.mockImplementation(async (b: Backup) => { expect(fake.changes).toEqual([]); expect(b.layers[0][0]).toBe(0x5c16); return 'auto.json' })
  store.selectKey(0, 0)
  await Promise.all([store.assign(4), store.assign(5)])
  expect(files.ensureAutoBackup).toHaveBeenCalledTimes(1)
  expect(fake.code(0, 0, 0)).toBe(5)
  expect(s().keymap[0][0]).toBe(5)
})
test('no backup, no change', async () => {
  await store.reconnect(); files.ensureAutoBackup.mockRejectedValue(new Error('disk full'))
  store.selectKey(0, 0); await store.assign(4)
  expect(fake.changes).toEqual([])
  expect(s().message?.text).toMatch(/backup/i)
  expect(s().keymap[0][0]).toBe(0x5c16)
})
test('assigns on the layer that was open when clicked', async () => {
  await store.reconnect(); store.setLayer(2); store.selectKey(1, 1)
  const done = store.assign(4); store.setLayer(0); await done
  expect(fake.code(2, 1, 1)).toBe(4)
  expect(s().keymap[2][16]).toBe(4)
})
test('unplugging during a change is noticed', async () => {
  await store.reconnect(); store.selectKey(0, 0)
  fake.onSend = r => { if (r[0] === 5) fake.unplug() }
  await store.assign(4)
  expect(s().status).toBe('disconnected')
})
test('shows the real value when a change did not stick', async () => {
  await store.reconnect(); store.selectKey(0, 0); fake.ignoreWrites = true
  await store.assign(4)
  expect(s().keymap[0][0]).toBe(0x5c16)
  expect(s().message?.kind).toBe('error')
})
test('macros that are too long are not written', async () => {
  await store.reconnect()
  expect(await store.saveMacros([[{ t: 'text', text: 'a'.repeat(400) }]])).toBe(false)
  expect(fake.changes).toEqual([])
  expect(s().message?.text).toContain('401 of 385')
  expect(await store.saveMacros([[{ t: 'text', text: 'hi' }]])).toBe(true)
  expect([...fake.macros.slice(0, 3)]).toEqual([0x68, 0x69, 0])
  expect(files.ensureAutoBackup).toHaveBeenCalled()
})
test('no lighting control: nothing is written', async () => {
  await store.reconnect(); expect(s().lighting).toBeNull()
  await store.setLighting({ brightness: 3 })
  expect(fake.changes).toEqual([])
})
test('lighting changes reach the keyboard, the last one wins', async () => {
  setup({ lighting: 'v9' }); await store.reconnect()
  await Promise.all([1, 50, 99].map(brightness => store.setLighting({ brightness })))
  expect(fake.light.get(1)).toEqual([99])
  expect(s().lighting!.brightness).toBe(99)
})
test('tester shows pressed and tested keys and stops', async () => {
  await store.reconnect(); fake.pressed.add('0,0')
  store.startTester()
  await vi.waitFor(() => expect(s().pressed[0]).toBe(true))
  fake.pressed.clear()
  await vi.waitFor(() => expect(s().pressed[0]).toBe(false))
  expect(s().tested[0]).toBe(true)
  store.stopTester()
  await new Promise(r => setTimeout(r, 60))
  const count = fake.writes.length
  await new Promise(r => setTimeout(r, 100))
  expect(fake.writes.length).toBe(count)
})
test('loads a backup and shows it', async () => {
  await store.reconnect(); await store.backup()
  const saved = files.saveBackup.mock.calls[0][0] as Backup
  store.selectKey(0, 0); await store.assign(4)
  files.openBackup.mockResolvedValue(JSON.stringify(saved)); await store.restore()
  expect(fake.code(0, 0, 0)).toBe(0x5c16)
  expect(s().keymap[0][0]).toBe(0x5c16)
  files.openBackup.mockResolvedValue('nonsense'); fake.writes = []; await store.restore()
  expect(fake.changes).toEqual([])
  expect(s().message?.kind).toBe('error')
})
test('a backup is not loaded onto a keyboard that was swapped in meanwhile', async () => {
  await store.reconnect(); await store.backup()
  const saved = files.saveBackup.mock.calls[0][0] as Backup
  saved.layers[0][0] = 9
  files.openBackup.mockImplementation(async () => { await store.reconnect(); return JSON.stringify(saved) })
  await store.restore()
  expect(fake.changes).toEqual([])
  expect(s().message?.kind).toBe('error')
})
test('macros the app cannot read are only replaced when asked', async () => {
  fake.macros.fill(0xff); await store.reconnect()
  expect(s().macrosLocked).toBe(true)
  expect(await store.saveMacros([[{ t: 'text', text: 'hi' }]])).toBe(false)
  expect(fake.changes).toEqual([])
  store.unlockMacros()
  expect(await store.saveMacros([[{ t: 'text', text: 'hi' }]])).toBe(true)
  expect((files.ensureAutoBackup.mock.calls[0][0] as Backup).macros[0]).toBe(0xff)
})
test('warns when the last macro save was interrupted', async () => {
  fake.macros[384] = 0xff; await store.reconnect()
  expect(s().macrosLocked).toBe(false)
  expect(s().message?.text).toMatch(/interrupted/)
})
test('shows the brightness the keyboard really uses and keeps it', async () => {
  setup({ lighting: 'matrix', protocol: 12 }); await store.reconnect(); fake.brightnessLimit = 120
  await store.setLighting({ brightness: 250 })
  expect(s().lighting!.brightness).toBe(120)
  expect(s().message).toBeNull()
  await vi.waitFor(() => expect(fake.writes.some(w => w[0] === 9)).toBe(true), 2000)
})
test('no tester when the keyboard cannot report all keys', async () => {
  setup({ rows: 15, cols: 17 })
  files.definition.mockResolvedValue({ name: 'big', vendorId: 1, productId: 1, rows: 15, cols: 17, keymap: [['0,0', '14,16']], rgb: false })
  await store.reconnect(); fake.writes = []
  await store.startTester()
  expect(s().canTest).toBe(false)
  expect(fake.writes).toEqual([])
})
test('idle waits for a running macro save, also through the backup before it', async () => {
  await store.reconnect()
  await store.idle()
  let finished = false
  const saving = store.saveMacros(s().macros.map((m, i) => (i ? m : [{ t: 'text', text: 'hi' }] as typeof m))).then(ok => { finished = true; return ok })
  await store.idle()
  expect(finished).toBe(true)
  expect(await saving).toBe(true)
})
test('idle waits until a whole backup is loaded', async () => {
  await store.reconnect(); await store.backup()
  files.openBackup.mockResolvedValue(JSON.stringify(files.saveBackup.mock.calls[0][0]))
  const started = new Promise<void>(r => { store.subscribe(() => { if (s().busy) r() }) })
  let finished = false
  const loading = store.restore().then(() => { finished = true })
  await started
  expect(finished).toBe(false)
  await store.idle()
  expect(s().message?.text).toBe('Backup loaded')
  await loading
})
