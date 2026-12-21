export const rows = ['`1234567890-=', 'qwertyuiop[]\\', "asdfghjkl;'", 'zxcvbnm,./']
export const keys = [...rows.join('')]
const codes = [
  'Backquote',
  ...'1234567890'.split('').map((v) => 'Digit' + v),
  'Minus',
  'Equal',
  ...letters('qwertyuiop'),
  'BracketLeft',
  'BracketRight',
  'Backslash',
  ...letters('asdfghjkl'),
  'Semicolon',
  'Quote',
  ...letters('zxcvbnm'),
  'Comma',
  'Period',
  'Slash',
]
function letters(s: string) {
  return [...s.toUpperCase()].map((c) => 'Key' + c)
}
export const fromCode = (code: string) => keys[codes.indexOf(code)]
export const pitches = Array.from({ length: 88 }, (_, i) => 21 + i)
export const split = 65
export const isHigh = (n: number) => n >= split
export const noteName = (n: number) =>
  ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][n % 12] +
  (Math.floor(n / 12) - 1)
export const isBlack = (n: number) => noteName(n).includes('♯')
export const defaults = () => [...keys.slice(0, 44), ...keys.slice(4), keys[3]]
export const valid = (v: unknown): v is string[] =>
  Array.isArray(v) &&
  v.length === 88 &&
  v.every((k) => keys.includes(k)) &&
  [v.slice(0, 44), v.slice(44)].every((zone) => new Set(zone).size === 44)
// Retire Space in each zone without disturbing any other saved bindings.
export function migrateMapping(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length !== pitches.length) return
  const result = value.slice()
  const preferred = defaults()
  for (const start of [0, 44]) {
    const zone = result.slice(start, start + 44)
    const index = zone.indexOf(' ')
    if (index < 0) continue
    const i = start + index
    result[i] = [preferred[i], ...keys].find((k) => !zone.includes(k))
  }
  return valid(result) ? result : undefined
}
export function resolve(map: string[], key: string, shift: boolean): number | undefined {
  const i = shift ? map.lastIndexOf(key) : map.indexOf(key)
  return pitches[i]
}
export function binding(map: string[], pitch: number) {
  const key = map[pitch - 21]
  return { key, shift: resolve(map, key, false) !== pitch }
}
export function rebind(map: string[], pitch: number, key: string) {
  if (!keys.includes(key) || !pitches.includes(pitch)) throw Error('无效键位')
  const result = map.slice()
  const i = pitch - 21
  const j = map.findIndex((k, n) => k === key && isHigh(n + 21) === isHigh(pitch))
  if (j !== -1) result[j] = result[i]
  result[i] = key
  return result
}
export function sequence(map: string[], notes: number[]) {
  return notes
    .map((n) => {
      const b = binding(map, n)
      return (b.shift ? 'Shift+' : '') + b.key
    })
    .join(' ')
}
