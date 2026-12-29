import { expect, test } from 'vitest'
import { contrast, readTheme, THEMES, themeColors } from '../src/renderer/theme'

test('has the original palette first and four more', () => {
  expect(THEMES.map(t => t.name)).toEqual(['Ember', 'Lagoon', 'Forest', 'Berry', 'Rose'])
  expect(THEMES[0]).toMatchObject({ ground: '#251d19', cap: '#44352a', accent: '#f2c17b' })
  expect(themeColors(THEMES[0]).text).toBe('#f3e6d3')
})
test.each(THEMES)('$name is readable', theme => {
  const c = themeColors(theme)
  for (const [front, back] of [[c.text, theme.ground], [c.text, theme.cap], [c.onAccent, theme.accent], [c.accentText, theme.ground]])
    expect(contrast(front, back)).toBeGreaterThanOrEqual(4.5)
  expect(c.readable).toBe(true)
})
test('own colors get fitting text, light or dark', () => {
  const light = themeColors({ ground: '#ffffff', cap: '#eeeeee', accent: '#ffee00' })
  expect(light.dark).toBe(false)
  expect(contrast(light.text, '#eeeeee')).toBeGreaterThan(7)
  expect(contrast(light.onAccent, '#ffee00')).toBeGreaterThan(4.5)
  expect(light.accentText).toBe(light.text) // yellow on white can't be read
  expect(themeColors({ ground: '#000000', cap: '#222222', accent: '#ff0000' }).dark).toBe(true)
})
test.each(THEMES)('$name: the frame is darker than the background and key edges darker than keys', theme => {
  const c = themeColors(theme)
  expect(contrast(c.well, '#000000')).toBeLessThan(contrast(theme.ground, '#000000'))
  expect(contrast(c.edge, '#000000')).toBeLessThan(contrast(theme.cap, '#000000'))
  expect(contrast(c.text, c.well)).toBeGreaterThanOrEqual(4.5)
})
test('says when no text color can work', () => {
  expect(themeColors({ ground: '#ffffff', cap: '#000000', accent: '#ff0000' }).readable).toBe(false)
})
test('a broken saved choice falls back to the original', () => {
  for (const bad of [null, '', '{', '{}', '{"ground":"red","cap":"#000000","accent":"#000000"}', '5', 'null'])
    expect(readTheme(bad)).toBe(THEMES[0])
  expect(readTheme('{"name":"Berry"}')).toBe(THEMES[3])
  expect(readTheme('{"ground":"#111111","cap":"#222222","accent":"#33ff33"}')).toEqual({ ground: '#111111', cap: '#222222', accent: '#33ff33' })
})
