import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { bounds, definitionPath, layoutKeys, type Definition } from '../src/core/layout'

const kbd67 = (): Definition => JSON.parse(readFileSync('resources/definitions/v2/4b42-1226.json', 'utf8'))

test('finds the file for a keyboard', () => {
  expect(definitionPath(0x4b42, 0x1226, 9)).toBe('v2/4b42-1226.json')
  expect(definitionPath(0x00ab, 0x1, 11)).toBe('v3/00ab-0001.json')
})
test('lays out the KBD67', () => {
  const def = kbd67(), keys = layoutKeys(def, 0)
  const at = (row: number, col: number) => keys.find(k => k.row === row && k.col === col)!
  expect([def.vendorId, def.productId, def.rows, def.cols]).toEqual([0x4b42, 0x1226, 5, 15])
  expect(keys.length).toBeGreaterThan(60)
  expect(new Set(keys.map(k => `${k.row},${k.col}`)).size).toBe(keys.length)
  expect(keys.every(k => k.row < 5 && k.col < 15)).toBe(true)
  expect(at(0, 13).w).toBe(2)
  expect(at(0, 14).x).toBe(15)
  expect(at(1, 0).y).toBe(1)
})
test('shows only the chosen variant, where the standard one sits', () => {
  const def: Definition = {
    name: 't', vendorId: 1, productId: 1, rows: 1, cols: 4, labels: ['Split backspace', ['Bottom', 'A', 'B', 'C']],
    keymap: [['0,0', { w: 2 }, '0,1\n\n\n0,0', { x: 1 }, '0,2\n\n\n0,1', '0,3\n\n\n0,1']],
  }
  expect(layoutKeys(def, 0b000).map(k => [k.col, k.x, k.w])).toEqual([[0, 0, 1], [1, 1, 2]])
  expect(layoutKeys(def, 0b100).map(k => [k.col, k.x, k.w])).toEqual([[0, 0, 1], [2, 1, 1], [3, 2, 1]])
})
test('handles rotated groups', () => {
  const [a, b] = layoutKeys({ name: 't', vendorId: 1, productId: 1, rows: 1, cols: 2, keymap: [[{ r: 15, rx: 4, ry: 2, x: 1 }, '0,0'], ['0,1']] }, 0)
  expect(a).toMatchObject({ r: 15, rx: 4, ry: 2, x: 5, y: 2 })
  expect(b).toMatchObject({ x: 4, y: 3 })
})
test('every bundled keyboard can be drawn', () => {
  const bad: string[] = []
  for (const dir of ['v2', 'v3']) for (const file of readdirSync(`resources/definitions/${dir}`)) {
    const def: Definition = JSON.parse(readFileSync(`resources/definitions/${dir}/${file}`, 'utf8'))
    try {
      const keys = layoutKeys(def, 0), { width, height } = bounds(keys)
      if (!keys.length || !(width > 0) || !(height > 0)) bad.push(`${dir}/${file}: empty`)
    } catch (e) { bad.push(`${dir}/${file}: ${e}`) }
  }
  expect(bad).toEqual([])
})
test('the frame includes the corners of rotated keys', () => {
  const key = { row: 0, col: 0, x: 0, y: 0, w: 2, h: 1, r: 90, rx: 0, ry: 0 }
  const b = bounds([key])
  expect([b.left, b.top, b.width, b.height].map(n => Math.round(n * 100) / 100 + 0)).toEqual([-1, 0, 1, 2])
})
test('old definitions say whether the lights have color', () => {
  const colorful = readdirSync('resources/definitions/v2').filter(f => JSON.parse(readFileSync(`resources/definitions/v2/${f}`, 'utf8')).rgb).length
  expect(colorful).toBeGreaterThan(100)
  expect(kbd67().rgb).toBe(false)
})
