// Usage: node scripts/keycode-tables.mjs <the-via/app checkout>
// Key numbers come from the-via/app (GPL-3.0), src/utils/key-to-byte.
import { readFileSync, writeFileSync } from 'node:fs'
for (const [name, file] of [['v9', 'default'], ['v10', 'v10'], ['v11', 'v11'], ['v12', 'v12']]) {
  const src = readFileSync(`${process.argv[2]}/src/utils/key-to-byte/${file}.ts`, 'utf8')
  const table = Object.fromEntries([...src.matchAll(/^\s*(\w+):\s*(0x[0-9a-f]+)/gim)].map(m => [m[1], Number(m[2])]))
  writeFileSync(`src/core/keycode-tables/${name}.json`, JSON.stringify(table, null, 1) + '\n')
  console.log(name, Object.keys(table).length)
}
