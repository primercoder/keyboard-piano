import { test, expect } from 'vitest'
import {
  fromCode,
  keys,
  defaults,
  valid,
  resolve,
  pitches,
  binding,
  rebind,
  sequence,
  noteName,
  isBlack,
} from '../src/mapping'
import { songs, parse } from '../src/songs'

test('US 48 positions include punctuation and space', () => {
  expect(keys).toHaveLength(48)
  expect(new Set(keys).size).toBe(48)
  const codes = [
    'Backquote',
    'Digit1',
    'Digit0',
    'Minus',
    'Equal',
    'KeyQ',
    'KeyP',
    'BracketLeft',
    'BracketRight',
    'Backslash',
    'KeyA',
    'Semicolon',
    'Quote',
    'KeyZ',
    'Comma',
    'Period',
    'Slash',
    'Space',
  ]
  expect(codes.map(fromCode).join('')).toBe("`10-=qp[]\\a;'z,./ ")
  expect(fromCode('Enter')).toBeUndefined()
})
test('88 keys with 52 whites, 40 shifted, four unpaired treble keys', () => {
  const map = defaults()
  expect(valid(map)).toBe(true)
  expect(new Set(map).size).toBe(48)
  expect(pitches.filter((n) => !isBlack(n))).toHaveLength(52)
  expect([21, 60, 64, 65, 108].map(noteName)).toEqual(['A0', 'C4', 'E4', 'F4', 'C8'])
  expect(pitches.filter((n) => binding(map, n).shift)).toHaveLength(40)
  for (const k of keys.slice(-4)) expect(resolve(map, k, false)).toBe(resolve(map, k, true))
  expect(sequence(map, [60, 76, 75, 108])).toBe('c Shift+e Shift+w Space')
})
test('any of the 48 keys may replace any binding and round-trip without ambiguity', () => {
  const map = defaults()
  for (const pitch of pitches)
    for (const key of keys) {
      const next = rebind(map, pitch, key)
      if (!valid(next) || next[pitch - 21] !== key) throw Error('invalid ' + pitch + ' ' + key)
      for (const n of pitches) {
        const b = binding(next, n)
        if (resolve(next, b.key, b.shift) !== n) throw Error('round trip ' + n)
      }
    }
  expect(map).toEqual(defaults())
})
test('releasing a shared binding removes Shift from corresponding high note', () => {
  const map = rebind(defaults(), 36, ' ')
  expect(sequence(map, [36, 76, 108])).toBe('Space e Shift+Space')
  expect(resolve(map, 'e', false)).toBe(76)
  expect(resolve(map, ' ', true)).toBe(108)
  expect(valid(Array(88).fill('e'))).toBe(false)
  expect(valid([''])).toBe(false)
  expect(() => rebind(map, 70, '&')).toThrow()
})
test('all scores have valid cumulative timings and playable notes', () => {
  expect(songs.length).toBeGreaterThanOrEqual(8)
  for (const song of songs) {
    let beat = 0
    for (const n of song.notes) {
      expect(n.beat).toBe(beat)
      expect(n.duration).toBeGreaterThan(0)
      expect(pitches).toContain(n.pitch)
      beat += n.duration
    }
    expect(song.beats).toBe(beat)
  }
  expect(parse('A0 C4:0.25 D#5 C8').map((n) => n.pitch)).toEqual([21, 60, 75, 108])
  expect(() => parse('H4')).toThrow()
})
