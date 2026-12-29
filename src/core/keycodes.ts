import v9 from './keycode-tables/v9.json'
import v10 from './keycode-tables/v10.json'
import v11 from './keycode-tables/v11.json'
import v12 from './keycode-tables/v12.json'

export const GROUPS = ['Basic', 'Media', 'Layers', 'Macros', 'Lighting', 'Special'] as const
export type Group = (typeof GROUPS)[number]
export interface KeyInfo { code: number; id: string; label: string; group: Group; dangerous?: boolean }

const TABLES: Record<number, Record<string, number>> = { 9: v9, 10: v10, 11: v11, 12: v12 }
const tableFor = (protocol: number) => TABLES[protocol] ?? v12

const LABELS: Record<string, string> = Object.fromEntries(`
KC_TRNS ▽|KC_ENT Enter|KC_ESC Esc|KC_BSPC Backspace|KC_TAB Tab|KC_SPC Space|KC_MINS -|KC_EQL =|KC_LBRC [|KC_RBRC ]|KC_BSLS \\
KC_NUHS ISO #|KC_SCLN ;|KC_QUOT '|KC_GRV \`|KC_COMM ,|KC_DOT .|KC_SLSH /|KC_CAPS Caps Lock|KC_PSCR Print Screen|KC_SLCK Scroll Lock
KC_PAUS Pause|KC_INS Insert|KC_HOME Home|KC_PGUP Page Up|KC_DEL Delete|KC_END End|KC_PGDN Page Down|KC_RGHT →|KC_LEFT ←|KC_DOWN ↓|KC_UP ↑
KC_NLCK Num Lock|KC_PSLS Num /|KC_PAST Num *|KC_PMNS Num -|KC_PPLS Num +|KC_PENT Num Enter|KC_PDOT Num .|KC_PEQL Num =|KC_PCMM Num ,
KC_NUBS ISO \\|KC_APP Menu|KC_RO Ro|KC_KANA Kana|KC_JYEN ¥|KC_HENK Henkan|KC_MHEN Muhenkan|KC_HAEN Han/Eng|KC_HANJ Hanja
KC_PWR Power off|KC_SLEP Sleep|KC_WAKE Wake|KC_MUTE Mute|KC_VOLU Volume +|KC_VOLD Volume -|KC_MNXT Next track|KC_MPRV Previous track
KC_MSTP Stop|KC_MPLY Play / Pause|KC_MSEL Media player|KC_EJCT Eject|KC_MAIL Mail|KC_CALC Calculator|KC_MYCM My Computer
KC_WWW_SEARCH Web search|KC_WWW_HOME Web home|KC_WWW_BACK Web back|KC_WWW_FORWARD Web forward|KC_WWW_STOP Web stop|KC_WWW_REFRESH Web refresh
KC_WWW_FAVORITES Favorites|KC_MFFD Fast forward|KC_MRWD Rewind|KC_BRIU Screen brighter|KC_BRID Screen darker|KC_MCTL Mission Control|KC_LPAD Launchpad
KC_LCTL Ctrl|KC_LSFT Shift|KC_LALT Alt|KC_LGUI Win|KC_RCTL Right Ctrl|KC_RSFT Right Shift|KC_RALT Right Alt|KC_RGUI Right Win
KC_MS_UP Mouse ↑|KC_MS_DOWN Mouse ↓|KC_MS_LEFT Mouse ←|KC_MS_RIGHT Mouse →|KC_MS_BTN1 Left click|KC_MS_BTN2 Right click|KC_MS_BTN3 Middle click
KC_MS_WH_UP Wheel ↑|KC_MS_WH_DOWN Wheel ↓|KC_MS_WH_LEFT Wheel ←|KC_MS_WH_RIGHT Wheel →|KC_MS_ACCEL0 Mouse slow|KC_MS_ACCEL1 Mouse medium|KC_MS_ACCEL2 Mouse fast
RESET Firmware update mode|QK_CLEAR_EEPROM Erase all settings|DEBUG Debug|MAGIC_TOGGLE_NKRO N-key rollover|KC_GESC Esc / \`
BL_ON Backlight on|BL_OFF Backlight off|BL_DEC Backlight -|BL_INC Backlight +|BL_TOGG Backlight on/off|BL_STEP Backlight next|BL_BRTG Backlight breathing
RGB_TOG Lights on/off|RGB_MOD Next effect|RGB_RMOD Previous effect|RGB_HUI Color +|RGB_HUD Color -|RGB_SAI Saturation +|RGB_SAD Saturation -
RGB_VAI Brightness +|RGB_VAD Brightness -|RGB_SPI Effect speed +|RGB_SPD Effect speed -|RGB_M_P Effect: plain|RGB_M_B Effect: breathing
RGB_M_R Effect: rainbow|RGB_M_SW Effect: swirl|RGB_M_SN Effect: snake|RGB_M_K Effect: knight|RGB_M_X Effect: xmas|RGB_M_G Effect: gradient|RGB_MODE_RGBTEST Effect: RGB test
RM_ON Key lights on|RM_OFF Key lights off|RM_TOGG Key lights on/off|RM_NEXT Key lights next effect|RM_PREV Key lights previous effect|RM_HUEU Key lights color +|RM_HUED Key lights color -
RM_SATU Key lights saturation +|RM_SATD Key lights saturation -|RM_VALU Key lights brighter|RM_VALD Key lights darker|RM_SPDU Key lights faster|RM_SPDD Key lights slower
KC_LSPO Shift / (|KC_RSPC Shift / )|KC_SFTENT Shift / Enter|KC_LCPO Ctrl / (|KC_RCPC Ctrl / )|KC_LAPO Alt / (|KC_RAPC Alt / )
FN_MO13 Fn 1 (3)|FN_MO23 Fn 2 (3)|KC_ASTG Auto Shift on/off|CMB_TOG Combos on/off|DYN_REC_START1 Record macro 1|DYN_REC_START2 Record macro 2
DYN_REC_STOP Stop recording|DYN_MACRO_PLAY1 Play recorded 1|DYN_MACRO_PLAY2 Play recorded 2|VLK_TOG Velocikey|OUT_AUTO Output: auto|OUT_USB Output: USB
`.trim().split(/[|\n]/).map(entry => [entry.slice(0, entry.indexOf(' ')), entry.slice(entry.indexOf(' ') + 1)]))

/** Named when a keyboard uses them, but left out of the picker. */
const HIDDEN = /^(_|MI_|HPT_|AU_|MU_|CLICKY_|MAGIC_(?!TOGGLE_NKRO)|(BR|EF|ES|H1|S1|H2|S2)_|KC_AS(?!TG)|CMB_O|KC_LANG|KC_INT|KC_(CLR|CLEAR|CLEAR_AGAIN|PRIOR|OUT|OPER|CRSEL|EXSEL|ERAS|SYSREQ|CANCEL|EXECUTE|HELP|MENU|SELECT|STOP|AGAIN|UNDO|CUT|COPY|PASTE|FIND|LCAP|LNUM|LSCR|KP_EQUAL_AS400|POWER)$)/
const MEDIA = /^KC_(MUTE|VOL|MNXT|MPRV|MSTP|MPLY|MSEL|EJCT|MAIL|CALC|MYCM|WWW_|MFFD|MRWD|BRI|MCTL|LPAD|PWR|SLEP|WAKE)/
const DANGEROUS = new Set(['RESET', 'QK_CLEAR_EEPROM'])

function labelOf(id: string) {
  if (id === 'KC_NO') return ''
  if (LABELS[id]) return LABELS[id]
  const pad = /^KC_P(\d)$/.exec(id)
  if (pad) return `Num ${pad[1]}`
  const mouse = /^KC_MS_BTN(\d)$/.exec(id)
  if (mouse) return `Mouse ${mouse[1]}`
  return id.replace(/^KC_/, '').replaceAll('_', ' ')
}
function groupOf(id: string): Group {
  if (MEDIA.test(id)) return 'Media'
  if (/^(BL|RGB|RM)_/.test(id)) return 'Lighting'
  if (id.startsWith('FN_MO')) return 'Layers'
  if (id.startsWith('KC_') && !/^KC_(MS_|GESC|[LR][SCA]P[OC]|SFTENT|ASTG)/.test(id)) return 'Basic'
  return 'Special'
}

const LAYER_KEYS = [
  ['MO', '_QK_MOMENTARY', 'Hold for layer'], ['TG', '_QK_TOGGLE_LAYER', 'Layer on/off'], ['TO', '_QK_TO', 'Go to layer'],
  ['TT', '_QK_LAYER_TAP_TOGGLE', 'Hold or tap layer'], ['OSL', '_QK_ONE_SHOT_LAYER', 'Next key from layer'], ['DF', '_QK_DEF_LAYER', 'Main layer'],
] as const

const MODS = [[1, 'CTL', 'Ctrl'], [2, 'SFT', 'Shift'], [4, 'ALT', 'Alt'], [8, 'GUI', 'Win']] as const
const modsIn = (bits: number) => MODS.filter(([bit]) => bits & bit)
const side = (bits: number) => (bits & 16 ? 'R' : 'L')
const modNames = (bits: number) => modsIn(bits).map(m => m[2]).join('+')

const names = new Map<Record<string, number>, Map<number, string>>()
function nameOf(table: Record<string, number>, code: number) {
  let map = names.get(table)
  if (!map) {
    map = new Map()
    for (const [id, value] of Object.entries(table)) if (!id.startsWith('_') && !map.has(value)) map.set(value, id)
    names.set(table, map)
  }
  return map.get(code)
}

export function describe(code: number, protocol: number): { id: string; label: string } {
  const t = tableFor(protocol)
  const id = nameOf(t, code)
  if (id) return { id, label: labelOf(id) }
  const inside = (range: string) => code >= t[range] && code <= t[`${range}_MAX`]
  const basic = describeBasic(code & 255, t)

  if (inside('_QK_MACRO')) { const n = code - t._QK_MACRO; return { id: `MACRO(${n})`, label: `Macro ${n + 1}` } }
  if (inside('_QK_KB')) { const n = code - t._QK_KB; return { id: `CUSTOM(${n})`, label: `Custom ${n + 1}` } }
  for (const [name, range, text] of LAYER_KEYS)
    if (inside(range)) { const n = code - t[range]; return { id: `${name}(${n})`, label: `${text} ${n}` } }
  if (inside('_QK_LAYER_TAP') && basic) {
    const layer = (code >> 8) & 15
    return { id: `LT(${layer},${basic.id})`, label: `${basic.label} / hold: layer ${layer}` }
  }
  const mods = (code >> 8) & 31
  if (inside('_QK_MOD_TAP') && basic && modsIn(mods).length)
    return { id: `MT(${modsIn(mods).map(m => `MOD_${side(mods)}${m[1]}`).join('|')},${basic.id})`, label: `${basic.label} / hold: ${modNames(mods)}` }
  if (inside('_QK_MODS') && basic && modsIn(mods).length)
    return { id: modsIn(mods).reduceRight((inner, m) => `${side(mods)}${m[1]}(${inner})`, basic.id), label: `${modNames(mods)}+${basic.label}` }

  const text = `0x${code.toString(16).toUpperCase().padStart(4, '0')}`
  return { id: text, label: text }
}
function describeBasic(code: number, table: Record<string, number>) {
  const id = nameOf(table, code)
  return id ? { id, label: labelOf(id) } : null
}

/** Everything the picker offers for this keyboard. */
export function keycodesFor(protocol: number, layers: number, macros: number): KeyInfo[] {
  const t = tableFor(protocol)
  const out: KeyInfo[] = []
  const add = (code: number, group?: Group) => {
    const { id, label } = describe(code, protocol)
    out.push({ code, id, label, group: group ?? groupOf(id), ...(DANGEROUS.has(id) && { dangerous: true }) })
  }
  for (const [id, code] of Object.entries(t)) if (!HIDDEN.test(id) && nameOf(t, code) === id) add(code)
  for (const [, range] of LAYER_KEYS) for (let n = 0; n < layers; n++) add(t[range] + n, 'Layers')
  for (let n = 0; n < Math.min(macros, t._QK_MACRO_MAX - t._QK_MACRO + 1); n++) add(t._QK_MACRO + n, 'Macros')
  return out
}

/** Ctrl = 1, Shift = 2, Alt = 4, Win = 8. Only plain keys can carry modifiers. */
export const withMods = (code: number, mods: number) => (code > 3 && code < 256 ? (mods << 8) | code : code)
