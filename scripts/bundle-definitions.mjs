// Usage: node scripts/bundle-definitions.mjs <the-via/keyboards checkout, branch master>
// Keyboard definitions come from the-via/keyboards (GPL-3.0).
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const hex = n => n.toString(16).padStart(4, '0')
const out = 'resources/definitions'
rmSync(out, { recursive: true, force: true })
for (const [from, to] of [['src', 'v2'], ['v3', 'v3']]) {
  mkdirSync(join(out, to), { recursive: true })
  const seen = new Map(), bad = []
  let twice = 0
  for (const file of readdirSync(join(process.argv[2], from), { recursive: true }).filter(f => f.endsWith('.json')).sort()) {
    try {
      const d = JSON.parse(readFileSync(join(process.argv[2], from, file), 'utf8'))
      const vendorId = Number(d.vendorId), productId = Number(d.productId)
      if (!d.layouts?.keymap || !d.matrix?.rows || !(vendorId >= 0) || !(productId >= 0)) throw new Error('incomplete')
      const name = `${hex(vendorId)}-${hex(productId)}.json`
      if (seen.has(name)) { twice++; continue }
      seen.set(name, file)
      // Older firmware answers color requests even without color lights, so the definition has to say.
      const lighting = JSON.stringify(d.lighting?.extends ?? d.lighting ?? '')
      writeFileSync(join(out, to, name), JSON.stringify({
        name: d.name, vendorId, productId, rows: d.matrix.rows, cols: d.matrix.cols, rgb: /rgblight/.test(lighting), labels: d.layouts.labels, keymap: d.layouts.keymap,
      }))
    } catch (e) { bad.push(`${file}: ${e.message.slice(0, 60)}`) }
  }
  console.log(to, 'written', seen.size, 'same id, first kept', twice, 'skipped', bad.length, bad.slice(0, 3))
}
