export interface Definition {
  name: string; vendorId: number; productId: number; rows: number; cols: number
  /** Has color lights. Only matters before protocol 11. */
  rgb?: boolean
  /** Keyboard Layout Editor rows; the first legend is "row,col", the fourth "option,choice". */
  keymap: unknown[][]
  labels?: (string | string[])[] | null
}
export interface KeyRect { row: number; col: number; x: number; y: number; w: number; h: number; r: number; rx: number; ry: number }

const hex = (n: number) => n.toString(16).padStart(4, '0')
export const definitionPath = (vid: number, pid: number, protocol: number) =>
  `${protocol >= 11 ? 'v3' : 'v2'}/${hex(vid)}-${hex(pid)}.json`

/** The choice made for each layout option. The last option sits in the lowest bits. */
function choices(labels: Definition['labels'], bits: number) {
  const out: number[] = []
  for (const label of [...(labels ?? [])].reverse()) {
    const size = Array.isArray(label) ? 2 ** Math.ceil(Math.log2(Math.max(2, label.length - 1))) : 2
    out.unshift(bits % size)
    bits = Math.floor(bits / size)
  }
  return out
}

export function layoutKeys(def: Definition, options: number): KeyRect[] {
  const always: KeyRect[] = []
  const variants = new Map<string, KeyRect[]>()
  let r = 0, rx = 0, ry = 0, x = 0, y = 0
  for (const row of def.keymap) {
    if (!Array.isArray(row)) continue // information about the layout, not keys
    let w = 1, h = 1
    for (const item of row) {
      if (typeof item !== 'string') {
        const p = item as Partial<Record<'r' | 'rx' | 'ry' | 'x' | 'y' | 'w' | 'h', number>>
        if (p.r !== undefined) r = p.r
        if (p.rx !== undefined || p.ry !== undefined) { rx = p.rx ?? rx; ry = p.ry ?? ry; x = rx; y = ry }
        x += p.x ?? 0; y += p.y ?? 0; w = p.w ?? w; h = p.h ?? h
        continue
      }
      const legends = item.split('\n')
      const position = /^(\d+)\s*,\s*(\d+)$/.exec(legends[0].trim())
      if (position) {
        const key = { row: +position[1], col: +position[2], x, y, w, h, r, rx, ry }
        const variant = legends[3]?.trim()
        if (variant) variants.set(variant, [...(variants.get(variant) ?? []), key])
        else always.push(key)
      }
      x += w; w = 1; h = 1
    }
    x = rx; y++
  }
  const chosen = choices(def.labels, options)
  const least = (keys: KeyRect[], axis: 'x' | 'y') => Math.min(...keys.map(k => k[axis]))
  for (const [id, keys] of variants) {
    const [option, choice] = id.split(',').map(Number)
    if ((chosen[option] ?? 0) !== choice) continue
    const standard = variants.get(`${option},0`) ?? keys
    const dx = least(standard, 'x') - least(keys, 'x'), dy = least(standard, 'y') - least(keys, 'y')
    always.push(...keys.map(k => ({ ...k, x: k.x + dx, y: k.y + dy })))
  }
  return always
}

/** The frame around all keys, rotated ones included. */
export function bounds(keys: KeyRect[]) {
  const xs: number[] = [], ys: number[] = []
  for (const { x, y, w, h, r, rx, ry } of keys) {
    const cos = Math.cos((r * Math.PI) / 180), sin = Math.sin((r * Math.PI) / 180)
    for (const [cx, cy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
      xs.push(rx + (cx - rx) * cos - (cy - ry) * sin)
      ys.push(ry + (cx - rx) * sin + (cy - ry) * cos)
    }
  }
  const left = Math.min(...xs), top = Math.min(...ys)
  return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top }
}
