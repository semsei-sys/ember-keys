import { BackupError, parseBackup, restoreBackup, takeBackup, type Backup, type BoardInfo } from '../core/backup'
import { definitionPath, layoutKeys, type Definition, type KeyRect } from '../core/layout'
import { detectLighting, type Lighting, type LightingControl } from '../core/lighting'
import { decodeMacros, encodeMacros, MacroError, macrosIntact, type Step } from '../core/macros'
import { ViaError, type Transport } from '../core/transport'
import { canReadMatrix, Via } from '../core/via'

export interface Files {
  definition(path: string): Promise<Definition | null>
  /** Never replaces the first backup of a keyboard; later ones get their own file. */
  ensureAutoBackup(b: Backup): Promise<string>
  saveBackup(b: Backup): Promise<string | null>
  openBackup(): Promise<string | null>
}
export interface Connection { transport: Transport; vendorId: number; productId: number; name: string }
export interface Message { kind: 'info' | 'error'; text: string }
export interface State {
  status: 'searching' | 'ready' | 'unsupported' | 'disconnected'
  message: Message | null
  busy: string | null
  board: BoardInfo | null
  keys: KeyRect[]
  keymap: number[][]
  layer: number
  selected: { row: number; col: number } | null
  macros: Step[][]
  /** The macro memory holds something this app would lose by saving. */
  macrosLocked: boolean
  lighting: Lighting | null
  canTest: boolean
  pressed: boolean[]
  tested: boolean[]
}
export type Store = ReturnType<typeof createStore>

const EMPTY: State = {
  status: 'searching', message: null, busy: null, board: null, keys: [], keymap: [], layer: 0, selected: null,
  macros: [], macrosLocked: false, lighting: null, canTest: false, pressed: [], tested: [],
}

export function createStore(deps: { connect(): Promise<Connection | null>; files: Files; timeoutMs?: number }) {
  let state = EMPTY
  const listeners = new Set<() => void>()
  const set = (change: Partial<State>) => { state = { ...state, ...change }; listeners.forEach(l => l()) }
  const say = (kind: Message['kind'], text: string) => set({ message: { kind, text } })

  let via: Via | null = null
  let light: LightingControl | null = null
  let backedUp: Promise<unknown> | null = null
  let attempt = 0
  let testing = 0
  let writing = 0

  function disconnected() {
    attempt++; testing++; via = null; light = null; backedUp = null
    set({ ...EMPTY, status: 'disconnected' })
  }
  function failed(e: unknown) {
    if (e instanceof ViaError && e.kind === 'timeout') return disconnected()
    say('error', e instanceof Error ? e.message : String(e))
  }

  async function reconnect() {
    const mine = ++attempt
    testing++; via = null; light = null; backedUp = null; pendingLight = null
    set(EMPTY)
    try {
      const found = await deps.connect()
      if (mine !== attempt) return
      if (!found) return disconnected()
      const v = new Via(found.transport, deps.timeoutMs)
      const unsupported = (text: string) => { if (mine === attempt) set({ status: 'unsupported', message: { kind: 'error', text } }) }
      const protocol = await v.protocol()
      if (protocol < 9 || protocol > 12)
        return unsupported(`${found.name} uses VIA protocol ${protocol}. Ember Keys works with 9 to 12, so it won't change anything on it.`)
      const def = await deps.files.definition(definitionPath(found.vendorId, found.productId, protocol))
      if (!def) return unsupported(`Ember Keys doesn't have a layout for ${found.name}.`)
      const { count, bytes } = await v.macroInfo()
      const board: BoardInfo = {
        name: found.name || def.name, vendorId: found.vendorId, productId: found.productId, protocol, rows: def.rows, cols: def.cols,
        layers: await v.layerCount(), macroCount: count, macroBytes: bytes, rgb: !!def.rgb,
      }
      const keys = layoutKeys(def, def.labels?.length ? await v.layoutOptions() : 0)
      const keymap = await v.readKeymap(board.layers, board.rows, board.cols)
      const memory = readMemory(await v.readMacros(bytes), board)
      const control = await detectLighting(v, protocol, board.rgb)
      const lighting = control && await control.read()
      if (mine !== attempt) return
      via = v; light = control
      set({ status: 'ready', board, keys, keymap, lighting, canTest: canReadMatrix(board.rows, board.cols, protocol), ...memory })
    } catch (e) {
      if (mine !== attempt) return
      disconnected()
      if (!(e instanceof ViaError)) say('error', `The keyboard could not be opened. Close other keyboard apps and try again. (${e instanceof Error ? e.message : e})`)
    }
  }

  const readMemory = (bytes: Uint8Array, { macroCount, protocol }: BoardInfo): Pick<State, 'macros' | 'macrosLocked' | 'message'> => {
    const macrosLocked = !macrosIntact(bytes, macroCount, protocol)
    const interrupted = !macrosLocked && (bytes.at(-1) ?? 0) !== 0
    return {
      macros: macrosLocked ? Array.from({ length: macroCount }, () => []) : decodeMacros(bytes, macroCount, protocol), macrosLocked,
      message: interrupted ? { kind: 'error', text: "The last macro save was interrupted, so macros don't play. Load a backup, or change and save your macros." } : state.message,
    }
  }

  /** Runs a change, but only once the original setup is safe on disk. */
  async function change(run: (v: Via, board: BoardInfo) => Promise<void>): Promise<boolean> {
    const v = via, board = state.board
    if (!v || !board) return false
    writing++
    try { return await safely(v, board, run) } finally { writing-- }
  }
  async function safely(v: Via, board: BoardInfo, run: (v: Via, board: BoardInfo) => Promise<void>): Promise<boolean> {
    try {
      backedUp ??= takeBackup(v, board).then(b => deps.files.ensureAutoBackup(b))
      await backedUp
    } catch (e) {
      backedUp = null
      if (v !== via) return false
      if (e instanceof ViaError) failed(e)
      else say('error', `Nothing was changed, because the backup of your original setup could not be saved. (${e instanceof Error ? e.message : e})`)
      return false
    }
    try { await run(v, board); return true } catch (e) { if (v === via) failed(e); return false }
  }

  const setCode = (layer: number, index: number, code: number) =>
    set({ keymap: state.keymap.map((l, i) => (i === layer ? l.with(index, code) : l)) })

  async function assign(code: number) {
    const { selected, layer } = state
    if (!selected || state.busy) return
    const { row, col } = selected
    await change(async (v, board) => {
      const index = row * board.cols + col
      try {
        await v.setKey(layer, row, col, code)
        setCode(layer, index, code)
        if (state.message) set({ message: null })
      } catch (e) {
        if (e instanceof ViaError && e.kind === 'mismatch') setCode(layer, index, await v.getKey(layer, row, col))
        throw e
      }
    })
  }

  async function saveMacros(macros: Step[][]) {
    const board = state.board
    if (!board || state.busy) return false
    if (state.macrosLocked) { say('error', "Nothing was saved, because it would erase macros that Ember Keys can't read."); return false }
    let data: Uint8Array
    try { data = encodeMacros(macros, board.macroBytes, board.protocol) } catch (e) {
      if (e instanceof MacroError) { say('error', e.message); return false }
      throw e
    }
    const saved = await change(v => v.writeMacros(data))
    if (saved) { set({ macros: decodeMacros(data, board.macroCount, board.protocol) }); say('info', 'Macros saved') }
    return saved
  }

  let pendingLight: Partial<Lighting> | null = null
  let lightRun: Promise<unknown> | null = null
  let saveTimer: ReturnType<typeof setTimeout> | undefined
  /** Slider moves arrive faster than the keyboard takes them, so only the newest values are sent. */
  async function setLighting(p: Partial<Lighting>) {
    if (!light || !state.lighting || state.busy) return
    pendingLight = { ...pendingLight, ...p }
    set({ lighting: { ...state.lighting, ...p } })
    lightRun ??= change(async () => {
      while (pendingLight && light) {
        const next = pendingLight; pendingLight = null
        const now = await light.set(next)
        if (!pendingLight) set({ lighting: now })
      }
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => { light?.save().catch(failed) }, 600)
    }).finally(() => { lightRun = null })
    await lightRun
  }

  async function backup() {
    if (!via || !state.board || state.busy) return
    try {
      const path = await deps.files.saveBackup(await takeBackup(via, state.board))
      if (path) say('info', `Backup saved to ${path}`)
    } catch (e) { failed(e) }
  }

  async function restore() {
    const v = via, board = state.board
    if (!v || !board || state.busy) return
    let b: Backup
    try {
      const json = await deps.files.openBackup()
      if (json === null) return
      if (v !== via) return say('error', 'The keyboard was reconnected while you chose the file. Nothing was loaded, please try again.')
      b = parseBackup(json, board)
    } catch (e) { return say('error', e instanceof BackupError ? e.message : `The file could not be opened. (${e})`) }
    set({ busy: 'Loading backup' })
    const loaded = await change(v => restoreBackup(v, b, (done, total) => set({ busy: `Loading backup, ${Math.round((done / total) * 100)}%` })))
    // Show what the keyboard really holds, also when loading stopped halfway.
    if (v === via) await change(async v => set({
      keymap: await v.readKeymap(board.layers, board.rows, board.cols),
      ...readMemory(await v.readMacros(board.macroBytes), board),
      lighting: light && await light.read(),
    }))
    set({ busy: null })
    if (loaded) say('info', 'Backup loaded')
  }

  async function startTester() {
    const mine = ++testing, v = via, board = state.board
    if (!v || !board || !state.canTest) return
    set({ pressed: [], tested: [] })
    try {
      while (mine === testing) {
        const pressed = await v.matrixState(board.rows, board.cols, board.protocol)
        if (mine !== testing) return
        if (pressed.some((on, i) => on !== (state.pressed[i] ?? false)))
          set({ pressed, tested: pressed.map((on, i) => on || (state.tested[i] ?? false)) })
        await new Promise(r => setTimeout(r, 30))
      }
    } catch (e) { if (mine === testing) failed(e) }
  }

  /** Resolves when nothing is being written, so the app can close safely. */
  async function idle() {
    while (writing || state.busy) await new Promise(r => setTimeout(r, 30))
  }

  return {
    getState: () => state,
    subscribe: (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } },
    idle, reconnect, disconnected, assign, saveMacros, setLighting, backup, restore, startTester,
    stopTester: () => { testing++; set({ pressed: [] }) },
    selectKey: (row: number, col: number) => set({ selected: { row, col } }),
    setLayer: (layer: number) => set({ layer }),
    unlockMacros: () => set({ macrosLocked: false }),
    dismiss: () => set({ message: null }),
  }
}
