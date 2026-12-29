import type { Transport } from '../src/core/transport'

export interface FakeOptions {
  protocol?: number; layers?: number; rows?: number; cols?: number
  macroCount?: number; macroBytes?: number
  lighting?: 'none' | 'v9' | 'matrix' | 'underglow'
}

/** In-memory keyboard that answers like QMK's VIA firmware. */
export class FakeKeyboard implements Transport {
  o: Required<FakeOptions>
  keys: Uint8Array
  macros: Uint8Array
  light = new Map<number, number[]>([[1, [120]], [2, [5]], [3, [128]], [4, [20, 200]]])
  pressed = new Set<string>()
  writes: Uint8Array[] = []
  ignoreWrites = false
  brightnessLimit = 255
  unplugged = false
  /** Called before each request is handled. */
  onSend?: (r: Uint8Array) => void
  private listeners = new Set<(r: Uint8Array) => void>()

  constructor(options: FakeOptions = {}) {
    this.o = { protocol: 9, layers: 4, rows: 5, cols: 15, macroCount: 16, macroBytes: 385, lighting: 'none', ...options }
    this.keys = new Uint8Array(this.o.layers * this.o.rows * this.o.cols * 2)
    this.macros = new Uint8Array(this.o.macroBytes)
  }
  setCode(layer: number, row: number, col: number, code: number) {
    const i = this.index(layer, row, col); this.keys[i] = code >> 8; this.keys[i + 1] = code & 255
  }
  code(layer: number, row: number, col: number) {
    const i = this.index(layer, row, col); return (this.keys[i] << 8) | this.keys[i + 1]
  }
  /** Requests that change the keyboard. */
  get changes() { return this.writes.filter(w => [0x05, 0x06, 0x07, 0x09, 0x0a, 0x0b, 0x0f, 0x10, 0x13].includes(w[0])) }
  unplug() { this.unplugged = true }
  onReport(cb: (r: Uint8Array) => void) { this.listeners.add(cb); return () => { this.listeners.delete(cb) } }
  emit(r: Uint8Array) { for (const l of [...this.listeners]) l(r) }
  async send(report: Uint8Array) {
    if (report.length !== 32) throw new Error('report must be 32 bytes')
    this.writes.push(report.slice())
    this.onSend?.(report)
    if (this.unplugged) return
    const reply = this.handle(report.slice())
    queueMicrotask(() => this.emit(reply))
  }
  private index(l: number, r: number, c: number) { return ((l * this.o.rows + r) * this.o.cols + c) * 2 }
  private lightId(d: Uint8Array): [number, number] | null {
    const v = this.o.lighting
    if (v === 'v9') return d[1] >= 0x80 && d[1] <= 0x83 ? [d[1] - 0x7f, 2] : null
    if (v === 'matrix' || v === 'underglow') return d[1] === (v === 'matrix' ? 3 : 2) && this.light.has(d[2]) ? [d[2], 3] : null
    return null
  }
  private handle(d: Uint8Array): Uint8Array {
    const { protocol, rows, cols, layers, macroCount, macroBytes } = this.o
    const offset = (d[1] << 8) | d[2]
    const refuse = () => { d[0] = 0xff; return d }
    switch (d[0]) {
      case 0x01: d[1] = protocol >> 8; d[2] = protocol & 255; return d
      case 0x02: {
        if (d[1] === 2) { d.fill(0, 2, 6); return d }
        if (d[1] !== 3) return refuse()
        let i = 2, from = 0
        if (protocol >= 12) { from = d[2]; i = 3 }
        const per = Math.ceil(cols / 8)
        for (let r = from; r < rows && i + per <= (protocol >= 12 ? 31 : 32); r++)
          for (let b = per - 1; b >= 0; b--) {
            let v = 0
            for (let bit = 0; bit < 8; bit++) if (this.pressed.has(`${r},${b * 8 + bit}`)) v |= 1 << bit
            d[i++] = v
          }
        return d
      }
      case 0x04: { const c = this.code(d[1], d[2], d[3]); d[4] = c >> 8; d[5] = c & 255; return d }
      case 0x05: if (!this.ignoreWrites) this.setCode(d[1], d[2], d[3], (d[4] << 8) | d[5]); return d
      case 0x07: { const l = this.lightId(d); if (!l) return refuse(); const n = this.light.get(l[0])!.length; if (!this.ignoreWrites) this.light.set(l[0], [...d.slice(l[1], l[1] + n)].map(v => (l[0] === 1 ? Math.min(v, this.brightnessLimit) : v))); return d }
      case 0x08: { const l = this.lightId(d); if (!l) return refuse(); d.set(this.light.get(l[0])!, l[1]); return d }
      case 0x09: return this.o.lighting === 'none' ? refuse() : d
      case 0x0c: d[1] = macroCount; return d
      case 0x0d: d[1] = macroBytes >> 8; d[2] = macroBytes & 255; return d
      case 0x0e: d.set(this.macros.slice(offset, offset + d[3]), 4); return d
      case 0x0f: if (!this.ignoreWrites) this.macros.set(d.slice(4, 4 + d[3]), offset); return d
      case 0x11: d[1] = layers; return d
      case 0x12: d.set(this.keys.slice(offset, offset + d[3]), 4); return d
      default: return refuse()
    }
  }
}
