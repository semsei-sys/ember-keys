export interface Available { version: string; download(progress: (share: number) => void): Promise<void>; install(): Promise<void> }
export type UpdateState =
  | { step: 'idle' | 'checking' | 'newest' | 'failed' }
  | { step: 'available'; version: string }
  | { step: 'loading'; version: string; progress: number }
export type Updater = ReturnType<typeof createUpdater>

/** `idle` resolves once nothing is being written to the keyboard: installing closes the app. */
export function createUpdater(deps: { check(): Promise<Available | null>; idle(): Promise<void> }) {
  let state: UpdateState = { step: 'idle' }
  let found: Available | null = null
  const listeners = new Set<() => void>()
  const set = (next: UpdateState) => { state = next; listeners.forEach(l => l()) }
  const working = () => state.step === 'checking' || state.step === 'loading'

  async function look(quiet = false) {
    if (working()) return
    set({ step: 'checking' })
    try {
      found = await deps.check()
      set(found ? { step: 'available', version: found.version } : { step: quiet ? 'idle' : 'newest' })
    } catch (e) {
      console.error(e)
      set({ step: quiet ? 'idle' : 'failed' })
    }
  }

  async function click() {
    if (working()) return
    if (!found) return look()
    const { version } = found
    set({ step: 'loading', version, progress: 0 })
    try {
      await found.download(progress => set({ step: 'loading', version, progress }))
      await deps.idle()
      await found.install()
    } catch (e) {
      console.error(e)
      found = null
      set({ step: 'failed' })
    }
  }

  return { getState: () => state, subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }, look, click }
}
