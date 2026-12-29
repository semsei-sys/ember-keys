import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import type { Connection, Files } from './store'

/** Keyboard access and files live in Rust, see src-tauri/src/main.rs. */
export const files: Files = {
  async definition(path) {
    const answer = await fetch(`/definitions/${path}`)
    return answer.headers.get('content-type')?.includes('json') ? answer.json() : null
  },
  ensureAutoBackup: b => invoke('auto_backup', { vendorId: b.vendorId, productId: b.productId, date: b.createdAt.replace(/\W/g, '-'), json: JSON.stringify(b) }),
  saveBackup: b => invoke('save_backup', {
    name: `${b.name.replace(/[^\w -]+/g, '').trim() || 'keyboard'} ${b.createdAt.slice(0, 10)}.json`, json: JSON.stringify(b),
  }),
  openBackup: () => invoke('open_backup'),
}

const reports = new Set<(r: Uint8Array) => void>()
const listening = listen<number[]>('hid-report', e => { for (const cb of [...reports]) cb(Uint8Array.from(e.payload)) })

export async function connect(): Promise<Connection | null> {
  await listening
  const device = await invoke<Omit<Connection, 'transport'> | null>('hid_connect')
  return device && {
    ...device,
    transport: {
      send: report => invoke('hid_send', { report: [...report] }),
      onReport(cb) { reports.add(cb); return () => { reports.delete(cb) } },
    },
  }
}

/** Reconnects when a keyboard appears, not while one is there but silent. */
export function watch(onPlug: () => void, onUnplug: () => void) {
  let present = true
  listen('hid-unplugged', () => { present = false; onUnplug() })
  setInterval(async () => {
    const now = await invoke<boolean>('hid_present')
    if (now && !present) onPlug()
    present = now
  }, 1500)
}
