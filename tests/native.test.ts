import { expect, test, vi } from 'vitest'

const events = new Map<string, () => void>()
let plugged = true
vi.mock('@tauri-apps/api/core', () => ({ invoke: async () => plugged }))
vi.mock('@tauri-apps/api/event', () => ({ listen: async (name: string, cb: () => void) => { events.set(name, cb) } }))

test('reconnects after a replug that is faster than the check', async () => {
  vi.useFakeTimers()
  const { watch } = await import('../src/renderer/native')
  const plug = vi.fn(), unplug = vi.fn()
  watch(plug, unplug)
  await vi.advanceTimersByTimeAsync(1600)
  expect(plug).not.toHaveBeenCalled()
  events.get('hid-unplugged')!()
  await vi.advanceTimersByTimeAsync(1600)
  expect(unplug).toHaveBeenCalledTimes(1)
  expect(plug).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(5000)
  expect(plug).toHaveBeenCalledTimes(1)
  vi.useRealTimers()
})
