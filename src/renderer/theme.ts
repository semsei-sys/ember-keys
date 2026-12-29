export interface Theme { name?: string; ground: string; cap: string; accent: string; text?: string }

/** Ember is the original. The others are from colorhunt.co. */
export const THEMES: Theme[] = [
  { name: 'Ember', ground: '#251d19', cap: '#44352a', accent: '#f2c17b', text: '#f3e6d3' },
  { name: 'Lagoon', ground: '#0b132b', cap: '#1c2541', accent: '#5bc0be' },
  { name: 'Forest', ground: '#091413', cap: '#285a48', accent: '#b0e4cc' },
  { name: 'Berry', ground: '#3a0519', cap: '#670d2f', accent: '#ef88ad' },
  { name: 'Rose', ground: '#f4f0eb', cap: '#d5b0b0', accent: '#3b3b5e', text: '#1a1d46' },
]

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
function luminance(hex: string) {
  const [r, g, b] = channels(hex).map(v => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** WCAG contrast, 1 to 21. Text needs 4.5. */
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const mix = (a: string, b: string, share: number) =>
  '#' + channels(a).map((v, i) => Math.round(v * (1 - share) + channels(b)[i] * share).toString(16).padStart(2, '0')).join('')

const LIGHT = '#ffffff', DARK = '#000000'
export function themeColors({ ground, cap, accent, text: wanted }: Theme) {
  const worst = (color: string) => Math.min(contrast(color, ground), contrast(color, cap))
  const text = wanted ?? [mix(LIGHT, accent, 0.12), mix(DARK, accent, 0.12), LIGHT, DARK].find(c => worst(c) >= 7)
    ?? (worst(LIGHT) > worst(DARK) ? LIGHT : DARK)
  const onAccent = [ground, text, LIGHT, DARK].find(c => contrast(c, accent) >= 4.5)!
  const dark = luminance(ground) < 0.18
  return {
    text, onAccent, dark,
    // The frame around the keys and the shaded lower edge of each key.
    well: dark ? mix(ground, DARK, 0.28) : mix(ground, text, 0.12), edge: dark ? mix(cap, ground, 0.4) : mix(cap, text, 0.18),
    accentText: contrast(accent, ground) >= 4.5 ? accent : text,
    readable: worst(text) >= 4.5,
  }
}

export function readTheme(saved: string | null): Theme {
  try {
    const t = JSON.parse(saved ?? '') as Theme
    const known = THEMES.find(k => k.name === t.name)
    if (known) return known
    const { ground, cap, accent } = t
    if ([ground, cap, accent].every(c => /^#[0-9a-f]{6}$/.test(c))) return { ground, cap, accent }
  } catch { /* nothing useful saved */ }
  return THEMES[0]
}

export function applyTheme(theme: Theme) {
  const { text, onAccent, accentText, well, edge, dark } = themeColors(theme)
  const style = document.documentElement.style
  for (const [name, value] of Object.entries({ ground: theme.ground, cap: theme.cap, accent: theme.accent, text, 'on-accent': onAccent, 'accent-text': accentText, well, 'cap-edge': edge }))
    style.setProperty(`--${name}`, value)
  style.colorScheme = dark ? 'dark' : 'light'
  return dark
}
