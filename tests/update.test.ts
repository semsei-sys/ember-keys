import { expect, test } from 'vitest'
import { createUpdater, type Available } from '../src/renderer/update'

const release = (log: string[] = [], fail = false): Available => ({
  version: '0.3.0',
  async download(progress) { progress(0.5); log.push('downloaded'); if (fail) throw new Error('no connection') },
  async install() { log.push('installed') },
})
const idle = async () => {}

test('offers a newer version', async () => {
  const u = createUpdater({ check: async () => release(), idle })
  await u.look()
  expect(u.getState()).toEqual({ step: 'available', version: '0.3.0' })
})
test('says when this is the newest version', async () => {
  const u = createUpdater({ check: async () => null, idle })
  await u.click()
  expect(u.getState()).toEqual({ step: 'newest' })
})
test('the check at start stays quiet when offline, a click does not', async () => {
  const u = createUpdater({ check: async () => { throw new Error('offline') }, idle })
  await u.look(true)
  expect(u.getState()).toEqual({ step: 'idle' })
  await u.click()
  expect(u.getState().step).toBe('failed')
})
test('the check at start stays quiet when there is nothing new', async () => {
  const u = createUpdater({ check: async () => null, idle })
  await u.look(true)
  expect(u.getState()).toEqual({ step: 'idle' })
})
test('a click installs, but only once the keyboard is not being written to', async () => {
  const log: string[] = []
  let free = () => {}
  const u = createUpdater({ check: async () => release(log), idle: () => new Promise<void>(r => { free = r }) })
  const steps: unknown[] = []
  u.subscribe(() => steps.push(u.getState()))
  await u.look()
  const done = u.click()
  await new Promise(r => setTimeout(r, 5))
  expect(log).toEqual(['downloaded'])
  expect(steps).toContainEqual({ step: 'loading', version: '0.3.0', progress: 0.5 })
  free(); await done
  expect(log).toEqual(['downloaded', 'installed'])
})
test('a failed download installs nothing and can be tried again', async () => {
  const log: string[] = []
  let fail = true
  const u = createUpdater({ check: async () => release(log, fail), idle })
  await u.look(); await u.click()
  expect(u.getState().step).toBe('failed')
  expect(log).not.toContain('installed')
  fail = false
  await u.click(); await u.click()
  expect(log).toContain('installed')
})
test('two quick clicks download once', async () => {
  const log: string[] = []
  const u = createUpdater({ check: async () => release(log), idle })
  await u.look()
  await Promise.all([u.click(), u.click()])
  expect(log).toEqual(['downloaded', 'installed'])
})
