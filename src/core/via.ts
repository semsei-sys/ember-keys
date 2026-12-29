import { Requests, ViaError, type Transport } from './transport'

const CHUNK = 28
const u16 = (hi: number, lo: number) => (hi << 8) | lo
const bytes16 = (n: number) => [n >> 8, n & 255]

/** Before protocol 12 a keyboard can only report the first 28 bytes of its key matrix. */
export const canReadMatrix = (rows: number, cols: number, protocol: number) => protocol >= 12 || rows * Math.ceil(cols / 8) <= CHUNK

/** The VIA commands, as spoken by QMK firmware. */
export class Via {
  private requests: Requests
  constructor(transport: Transport, timeoutMs = 1000) { this.requests = new Requests(transport, timeoutMs) }

  private async ask(command: number, args: number[] = [], echo = 0) {
    const reply = await this.requests.request(command, args, echo)
    if (!reply) throw new ViaError('unsupported', 'The keyboard refused this command')
    return reply
  }
  private async readBuffer(command: number, length: number) {
    const out = new Uint8Array(length)
    for (let at = 0; at < length; at += CHUNK) {
      const size = Math.min(CHUNK, length - at)
      out.set((await this.ask(command, [...bytes16(at), size], 3)).slice(4, 4 + size), at)
    }
    return out
  }

  async protocol() { const r = await this.ask(0x01); return u16(r[1], r[2]) }
  async layerCount() { return (await this.ask(0x11))[1] }

  async getKey(layer: number, row: number, col: number) {
    const r = await this.ask(0x04, [layer, row, col], 3)
    return u16(r[4], r[5])
  }
  async setKey(layer: number, row: number, col: number, code: number) {
    await this.ask(0x05, [layer, row, col, ...bytes16(code)], 3)
    if (await this.getKey(layer, row, col) !== code) throw new ViaError('mismatch', 'The keyboard did not keep this key')
  }
  /** One array per layer, indexed by row * cols + col. */
  async readKeymap(layers: number, rows: number, cols: number) {
    const size = rows * cols
    const data = await this.readBuffer(0x12, layers * size * 2)
    return Array.from({ length: layers }, (_, l) =>
      Array.from({ length: size }, (_, k) => u16(data[(l * size + k) * 2], data[(l * size + k) * 2 + 1])))
  }

  async macroInfo() {
    const count = (await this.ask(0x0c))[1]
    const r = await this.ask(0x0d)
    return { count, bytes: u16(r[1], r[2]) }
  }
  readMacros(length: number) { return this.readBuffer(0x0e, length) }
  /** `data` must fill the whole macro memory. */
  async writeMacros(data: Uint8Array) {
    // Firmware won't play macros while the last byte is not 0, so a half-finished write can't run.
    await this.ask(0x0f, [...bytes16(data.length - 1), 1, 0xff], 3)
    for (let at = 0; at < data.length; at += CHUNK) {
      const part = data.slice(at, at + CHUNK)
      await this.ask(0x0f, [...bytes16(at), part.length, ...part], 3)
    }
    const back = await this.readMacros(data.length)
    if (back.some((b, i) => b !== data[i])) throw new ViaError('mismatch', 'The keyboard did not keep the macros')
  }

  async matrixState(rows: number, cols: number, protocol: number) {
    const perRow = Math.ceil(cols / 8)
    const paged = protocol >= 12
    const rowsPerReply = Math.floor(28 / perRow)
    const state = new Array<boolean>(rows * cols).fill(false)
    for (let from = 0; from < (paged ? rows : 1); from += rowsPerReply) {
      const r = await this.ask(0x02, paged ? [3, from] : [3], paged ? 2 : 1)
      const start = paged ? 3 : 2
      for (let row = from; row < Math.min(rows, from + rowsPerReply); row++)
        for (let col = 0; col < cols; col++) {
          const byte = r[start + (row - from) * perRow + (perRow - 1 - (col >> 3))]
          state[row * cols + col] = ((byte >> (col & 7)) & 1) === 1
        }
    }
    return state
  }
  async layoutOptions() {
    const r = await this.ask(0x02, [2], 1)
    return u16(r[2], r[3]) * 65536 + u16(r[4], r[5])
  }

  /** The bytes after the id, or null when the keyboard doesn't have this value. */
  async getValue(...id: number[]) {
    const r = await this.requests.request(0x08, id, id.length)
    return r && r.slice(1 + id.length)
  }
  async setValue(id: number[], data: number[]) { await this.ask(0x07, [...id, ...data], id.length) }
  async saveValues(channel?: number) { await this.ask(0x09, channel === undefined ? [] : [channel]) }
}
