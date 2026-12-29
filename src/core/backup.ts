import { detectLighting, type Lighting } from './lighting'
import type { Via } from './via'

export interface BoardInfo {
  name: string; vendorId: number; productId: number; protocol: number
  rows: number; cols: number; layers: number; macroCount: number; macroBytes: number
  rgb: boolean
}
/** Holds the raw numbers, so codes this app doesn't know survive too. */
export interface Backup {
  app: 'ember-keys'; version: 1; createdAt: string
  name: string; vendorId: number; productId: number; protocol: number; rows: number; cols: number
  layers: number[][]; macros: number[]; lighting: Lighting | null
}
export class BackupError extends Error {}

export async function takeBackup(via: Via, board: BoardInfo): Promise<Backup> {
  const { name, vendorId, productId, protocol, rows, cols } = board
  const lighting = await detectLighting(via, protocol, board.rgb)
  return {
    app: 'ember-keys', version: 1, createdAt: new Date().toISOString(), name, vendorId, productId, protocol, rows, cols,
    layers: await via.readKeymap(board.layers, rows, cols),
    macros: [...await via.readMacros(board.macroBytes)],
    lighting: lighting && await lighting.read(),
  }
}

const allWhole = (list: unknown, max: number) =>
  Array.isArray(list) && list.every(n => Number.isInteger(n) && n >= 0 && n <= max)

export function parseBackup(json: string, board: BoardInfo): Backup {
  let b: Backup
  try { b = JSON.parse(json) } catch { throw new BackupError('This file is damaged and cannot be read.') }
  if (b?.app !== 'ember-keys' || b.version !== 1) throw new BackupError('This is not an Ember Keys backup.')
  if (b.vendorId !== board.vendorId || b.productId !== board.productId)
    throw new BackupError(`This backup is for a different keyboard (${b.name}).`)
  if (b.protocol !== board.protocol)
    throw new BackupError('This backup was made with a different firmware version, where key numbers mean something else.')
  const size = board.rows * board.cols
  if (!Array.isArray(b.layers) || !Array.isArray(b.macros) || b.layers.length !== board.layers
    || b.layers.some(l => l?.length !== size) || b.macros.length !== board.macroBytes)
    throw new BackupError('This backup has a different size than the memory of this keyboard.')
  const light = b.lighting
  const lightFine = light === null || allWhole([light?.brightness, light?.effect, light?.speed, light?.hue, light?.sat], 255)
  if (!b.layers.every(l => allWhole(l, 0xffff)) || !allWhole(b.macros, 255) || !lightFine)
    throw new BackupError('This backup is damaged: it contains values that make no sense.')
  return b
}

export async function restoreBackup(via: Via, b: Backup, onProgress: (done: number, total: number) => void) {
  const now = await via.readKeymap(b.layers.length, b.rows, b.cols)
  const changed = b.layers.flatMap((layer, l) => layer.flatMap((code, k) => (code !== now[l][k] ? [{ l, k, code }] : [])))
  const total = changed.length + 2
  let done = 0
  for (const { l, k, code } of changed) {
    await via.setKey(l, Math.floor(k / b.cols), k % b.cols, code)
    onProgress(++done, total)
  }
  const stored = await via.readMacros(b.macros.length)
  // Any other last byte marks an interrupted save and would keep the macros from playing.
  const macros = Uint8Array.from(b.macros)
  if (macros.length) macros[macros.length - 1] = 0
  if (macros.some((v, i) => v !== stored[i])) await via.writeMacros(macros)
  onProgress(++done, total)
  const lighting = b.lighting && await detectLighting(via, b.protocol, true)
  if (lighting && JSON.stringify(await lighting.read()) !== JSON.stringify(b.lighting)) {
    await lighting.set(b.lighting!)
    await lighting.save()
  }
  onProgress(++done, total)
}
