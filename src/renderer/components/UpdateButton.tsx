import { useSyncExternalStore } from 'react'
import type { Updater, UpdateState } from '../update'

function label(s: UpdateState) {
  switch (s.step) {
    case 'idle': return 'Check for updates'
    case 'checking': return 'Checking…'
    case 'newest': return 'Up to date'
    case 'failed': return 'Update failed, try again'
    case 'available': return `Update to ${s.version} and restart`
    case 'loading': return s.progress < 1 ? `Updating, ${Math.round(s.progress * 100)}%` : 'Installing…'
  }
}

export function UpdateButton({ updater }: { updater: Updater }) {
  const state = useSyncExternalStore(updater.subscribe, updater.getState)
  return (
    <button className={state.step === 'available' ? 'primary' : undefined} aria-live="polite"
      disabled={state.step === 'checking' || state.step === 'loading'} onClick={updater.click}>{label(state)}</button>
  )
}
