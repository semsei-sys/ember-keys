import { expect, test } from 'vitest'
import { describe, keycodesFor, withMods } from '../src/core/keycodes'

test.each([
  [0x5c16, 'KC_GESC'], [0x5101, 'MO(1)'], [0x5012, 'TO(2)'], [0x5f12, 'MACRO(0)'], [0x5cc9, 'RGB_VAI'],
  [0x0104, 'LCTL(KC_A)'], [0x1104, 'RCTL(KC_A)'], [0x0304, 'LCTL(LSFT(KC_A))'], [0x412c, 'LT(1,KC_SPC)'], [0x6204, 'MT(MOD_LSFT,KC_A)'],
])('protocol 9: 0x%s is %s', (code, id) => expect(describe(code, 9).id).toBe(id))
test('numbers moved in protocol 12', () => {
  expect(describe(0x5221, 12).id).toBe('MO(1)')
  expect(describe(0x7700, 12).id).toBe('MACRO(0)')
})
test('labels are readable', () => {
  expect(describe(0x0001, 9).label).toBe('▽')
  expect(describe(0x0000, 9).label).toBe('')
  expect(describe(0x0004, 9).label).toBe('A')
  expect(describe(0x0104, 9).label).toBe('Ctrl+A')
})
test('unknown codes show as hex', () => {
  expect(describe(0x5f99, 9)).toEqual({ id: '0x5F99', label: '0x5F99' })
})
test('keys that stop the keyboard are marked', () => {
  const dangerous = (p: number) => keycodesFor(p, 4, 16).filter(k => k.dangerous).map(k => k.id)
  expect(dangerous(9)).toEqual(['RESET'])
  expect(dangerous(12)).toEqual(['RESET', 'QK_CLEAR_EEPROM'])
})
test.each([9, 10, 11, 12])('protocol %i: every offered key is unique, labelled and maps back', protocol => {
  const keys = keycodesFor(protocol, 4, 16)
  expect(new Set(keys.map(k => k.code)).size).toBe(keys.length)
  expect(keys.filter(k => describe(k.code, protocol).id !== k.id)).toEqual([])
  expect(keys.filter(k => !k.label && k.id !== 'KC_NO')).toEqual([])
  expect(keys.filter(k => k.group === 'Macros').length).toBe(16)
  expect(keys.filter(k => k.id.startsWith('MO(')).length).toBe(4)
})
test('adds modifiers to basic keys only', () => {
  expect(withMods(0x06, 1)).toBe(0x0106)
  expect(withMods(0x5c16, 1)).toBe(0x5c16)
  expect(withMods(0x06, 0)).toBe(0x06)
})
