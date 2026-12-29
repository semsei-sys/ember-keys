import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { check } from '@tauri-apps/plugin-updater'
import type { Connection, Files } from './store'
import type { Available } from './update'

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

/** Makes the title bar match. */
export const windowTheme = (dark: boolean) => { getCurrentWindow().setTheme(dark ? 'dark' : 'light').catch(console.error) }

/** Asks GitHub for a newer release. Rust checks its signature before installing. */
export async function newerVersion(): Promise<Available | null> {
  const update = await check({ timeout: 15000 })
  return update && {
    version: update.version,
    download(progress) {
      let total = 0, got = 0
      return update.download(e => {
        if (e.event === 'Started') total = e.data.contentLength ?? 0
        if (e.event === 'Progress') { got += e.data.chunkLength; if (total) progress(got / total) }
        if (e.event === 'Finished') progress(1)
      })
    },
    install: () => update.install(),
  }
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
