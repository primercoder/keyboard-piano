import { test, expect } from 'vitest'
import {
  fromCode,
  keys,
  defaults,
  valid,
  migrateMapping,
  resolve,
  pitches,
  binding,
  rebind,
  sequence,
  noteName,
  isBlack,
} from '../src/mapping'
import { songs, builtins } from '../src/songs'

test('US 47 positions include punctuation and reserve space for the metronome', () => {
  expect(keys).toHaveLength(47)
  expect(new Set(keys).size).toBe(47)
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
  expect(codes.map(fromCode).join('')).toBe("`10-=qp[]\\a;'z,./")
  expect(fromCode('Space')).toBeUndefined()
  expect(fromCode('Enter')).toBeUndefined()
})
test('88 keys with 52 whites, 41 shifted, three unpaired treble keys', () => {
  const map = defaults()
  expect(valid(map)).toBe(true)
  expect(new Set(map).size).toBe(47)
  expect(pitches.filter((n) => !isBlack(n))).toHaveLength(52)
  expect([21, 60, 64, 65, 108].map(noteName)).toEqual(['A0', 'C4', 'E4', 'F4', 'C8'])
  expect(pitches.filter((n) => binding(map, n).shift)).toHaveLength(41)
  for (const k of keys.slice(-3)) expect(resolve(map, k, false)).toBe(resolve(map, k, true))
  expect(sequence(map, [60, 76, 75, 108])).toBe('c Shift+e Shift+w Shift+3')
})
test('any of the 47 keys may replace any binding and round-trip without ambiguity', () => {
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
  const map = rebind(defaults(), 36, '/')
  expect(sequence(map, [36, 76, 107])).toBe('/ e Shift+/')
  expect(resolve(map, 'e', false)).toBe(76)
  expect(resolve(map, '/', true)).toBe(107)
  expect(valid(Array(88).fill('e'))).toBe(false)
  expect(valid([''])).toBe(false)
  expect(() => rebind(map, 70, '&')).toThrow()
})
test('all scores have ordered timestamps and playable notes', () => {
  expect(songs.length).toBeGreaterThanOrEqual(19)
  for (const id of [
    'cheng-nan-hua-yi-kai',
    'summer-local',
    'interstellar-day-one',
    'xyisx-flower',
    'auld-lang-syne',
  ])
    expect(builtins.has(id)).toBe(true)
  for (const song of songs) {
    let at = 0
    for (const n of song.notes) {
      expect(n.at).toBeGreaterThanOrEqual(at)
      expect(n.off).toBeGreaterThan(n.at)
      expect(pitches).toContain(n.pitch)
      expect(n).not.toHaveProperty('key')
      expect(n).not.toHaveProperty('shift')
      at = n.at
    }
    expect(song.length).toBeGreaterThan(at)
  }
})

import { Take, position } from '../src/performance'
test('a take retains press/release times, pedal, overlap and the final rest without audio', () => {
  const t = new Take(false)
  expect(t.finish(120)).toBeUndefined()
  t.down('e', 76, 500)
  t.down('e', 76, 515)
  t.down('mouse', 60, 560)
  t.sustain(true, 610)
  t.up('e', 700)
  t.sustain(false, 900)
  t.up('mouse', 950)
  const song = t.finish(1130)!
  expect(song.length).toBe(630)
  expect(song.notes).toEqual([
    { pitch: 76, at: 0, off: 200, ringUntil: 400 },
    { pitch: 60, at: 60, off: 450 },
  ])
  expect(position(song.notes, 59)).toBe(0)
  expect(position(song.notes, 60)).toBe(1)
})
test('full movements have polyphony and substantial length', () => {
  const movements = songs.filter((s) => s.kind === '完整乐章')
  expect(movements).toHaveLength(3)
  for (const s of movements) {
    expect(s.length).toBeGreaterThan(110000)
    expect(s.notes.some((n, i) => s.notes[i + 1]?.at === n.at)).toBe(true)
  }
})

import { zipSync, strToU8 } from 'fflate'
import { decodeScore, parsePack } from '../src/library'
import { filename, pcm, wavHeader } from '../src/export'
const demo = {
  format: 'pianora-1',
  id: 'demo',
  title: '乐曲',
  author: '作者',
  kind: '双手',
  length: 1000,
  notes: [
    [60, 0, 400, 80, 650],
    [72, 0, 200],
  ],
}
test('pack includes timestamped notes and rejects invalid or ambiguous input', () => {
  const raw = JSON.stringify(demo),
    data = strToU8(raw)
  expect(
    parsePack(zipSync({ 'demo.json': data, 'README.md': data }), true)[0].piece.notes[0].ringUntil,
  ).toBe(650)
  for (const name of ['../bad.json', 'lib/demo.json', '/demo.json']) {
    expect(() => parsePack(zipSync({ [name]: data }), true)).toThrow()
  }
  expect(() => parsePack(zipSync({ 'one.json': data, 'two.json': data }), true)).toThrow()
  for (const changes of [
    { id: '../test' },
    { notes: [] },
    { length: 1 },
    {
      notes: [
        [60, 20, 21],
        [65, 0, 1],
      ],
    },
    { notes: [[109, 0, 12]] },
    { notes: [[60, 0, 2, 45, 1]] },
    { notes: [[60, 0, 3, 150]] },
  ]) {
    expect(() => decodeScore(JSON.stringify({ ...demo, ...changes }))).toThrow()
  }
})
test('WAV header, clipping, interleave and safe portable filenames', () => {
  const h = wavHeader(3)
  expect(new TextDecoder().decode(h.slice(8, 16))).toBe('WAVEfmt ')
  expect(new TextDecoder().decode(h.slice(36, 40))).toBe('data')
  expect(new DataView(h.buffer).getUint32(40, true)).toBe(12)
  expect(new Int16Array(pcm(new Float32Array([2, 0]), new Float32Array([-2, 1])).buffer)).toEqual(
    new Int16Array([32767, -32767, 0, 32767]),
  )
  expect(filename('创作 08:55:43')).toBe('创作 08-55-43')
  expect(filename('CON')).toBe('_CON')
  expect(() => wavHeader(2 ** 30)).toThrow()
})

test('legacy maps retire space independently in both zones, preserving all other keys', () => {
  const legacy = [...keys.slice(0, 44), ...keys.slice(4), ' ']
  expect(valid(legacy)).toBe(false)
  expect(migrateMapping(legacy)).toEqual(defaults())
  expect(() => rebind(defaults(), 60, ' ')).toThrow()
  const custom = rebind(defaults(), 60, '/')
  custom[0] = ' '
  custom[50] = ' '
  const migrated = migrateMapping(custom)!
  expect(valid(migrated)).toBe(true)
  expect(migrated).not.toContain(' ')
  custom.forEach((k, i) => {
    if (k !== ' ') expect(migrated[i]).toBe(k)
  })
  expect(migrateMapping(migrated)).toEqual(migrated)
  expect(migrateMapping(Array(88).fill(' '))).toBeUndefined()
})
