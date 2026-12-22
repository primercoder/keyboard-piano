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
export const noteName = (n: number) =>
  ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][n % 12] +
  (Math.floor(n / 12) - 1)
export const isBlack = (n: number) => noteName(n).includes('♯')

// The left hand ends at 5 / T / G / B. Both lists run in pitch order.
// Keep the common major triads on A S D, G H J and K L ;.
const left = '`z1q2wax3esc4drfv5gtb'
const right = "6hynj7umik8,9lo.;0p/-'[=]\\"
export const hand = (key: string) => (left.includes(key) ? 'ShiftLeft' : 'ShiftRight')
export type Mapping = { layout: 'hands' | 'classic'; notes: string[] }
export type Modifier = 'ShiftLeft' | 'ShiftRight' | 'Shift'
export const defaults = (): Mapping => ({
  layout: 'hands',
  // A0–F2, F♯2–E6, F6–C8. The right hand extends by two octaves.
  notes: [...left, ...left, ...right, ...right.slice(2, 22)],
})
const classic = [...keys.slice(0, 44), ...keys.slice(4), keys[3]]
export function secondary(map: Mapping, n: number) {
  return map.layout === 'classic' ? n >= 65 : n < 42 || n > 88
}
export function valid(value: unknown): value is Mapping {
  if (!value || typeof value !== 'object' || !('layout' in value) || !('notes' in value))
    return false
  const { layout, notes } = value
  if ((layout !== 'classic' && layout !== 'hands') || !Array.isArray(notes) || notes.length !== 88)
    return false
  const map = { layout, notes } as Mapping
  const layers = [new Set<string>(), new Set<string>()]
  for (const pitch of pitches) {
    const key = notes[pitch - 21]
    const layer = layers[Number(secondary(map, pitch))]
    if (!keys.includes(key) || layer.has(key)) return false
    layer.add(key)
  }
  return true
}
// v1.5 and earlier stored two 44-note ranges as a flat array. Only upgrade
// untouched defaults. Preserve custom key assignments and their Shift behavior.
export function migrateMapping(value: unknown): Mapping | undefined {
  if (valid(value)) return value
  if (!Array.isArray(value) || value.length !== 88) return
  const notes = value.slice()
  for (const start of [0, 44]) {
    const zone = notes.slice(start, start + 44)
    const index = zone.indexOf(' ')
    if (index < 0) continue
    const i = start + index
    notes[i] = [classic[i], ...keys].find((k) => !zone.includes(k))
  }
  const result = { layout: 'classic', notes }
  if (!valid(result)) return
  return notes.every((k, i) => k === classic[i]) ? defaults() : result
}
export function assigned(map: Mapping, key: string, second: boolean): number | undefined {
  const i = map.notes.findIndex((k, i) => k === key && secondary(map, i + 21) === second)
  return pitches[i]
}
export function resolve(
  map: Mapping,
  key: string,
  shifts: ReadonlySet<string>,
): number | undefined {
  const shifted = map.layout === 'classic' ? shifts.size > 0 : shifts.has(hand(key))
  return assigned(map, key, shifted) ?? assigned(map, key, !shifted)
}
export function binding(map: Mapping, pitch: number) {
  const key = map.notes[pitch - 21]
  const shift: Modifier | undefined =
    secondary(map, pitch) && assigned(map, key, false) !== undefined
      ? map.layout === 'classic'
        ? 'Shift'
        : hand(key)
      : undefined
  return { key, shift }
}
export function rebind(map: Mapping, pitch: number, key: string): Mapping {
  if (!keys.includes(key) || !pitches.includes(pitch)) throw Error('无效键位')
  const notes = map.notes.slice()
  const old = assigned(map, key, secondary(map, pitch))
  if (old !== undefined) notes[old - 21] = notes[pitch - 21]
  notes[pitch - 21] = key
  return { layout: map.layout, notes }
}
const prefix = { ShiftLeft: 'LShift+', ShiftRight: 'RShift+', Shift: 'Shift+' }
export function sequence(map: Mapping, notes: number[]) {
  return notes
    .map((n) => {
      const { key, shift } = binding(map, n)
      return (shift ? prefix[shift] : '') + key
    })
    .join(' ')
}
