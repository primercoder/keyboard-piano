import { test, expect } from 'vitest'
import {
  rows,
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
const none = new Set<string>(),
  left = new Set(['ShiftLeft']),
  right = new Set(['ShiftRight']),
  both = new Set([...left, ...right])
test('triads on the home row, ascending pitch on every row and complete middle register', () => {
  const map = defaults()
  expect(valid(map)).toBe(true)
  expect(pitches.filter((n) => !isBlack(n))).toHaveLength(52)
  expect(sequence(map, [48, 52, 55, 60, 64, 67, 72, 76, 79, 84])).toBe("a s d g h j k l ; '")
  const direct = keys.map((k) => resolve(map, k, none)).sort((a, b) => a! - b!)
  expect(direct).toEqual(pitches.filter((n) => n >= 42 && n <= 88))
  for (const row of rows) {
    const order = [...row].map((k) => resolve(map, k, none))
    expect(order).toEqual(order.slice().sort((a, b) => a! - b!))
  }
  expect(sequence(map, [21, 60, 76, 75, 108])).toBe("LShift+` g l 9 RShift+'")
})
test('each Shift only affects its physical half, together they reach both extremes', () => {
  const map = defaults()
  const outer: number[] = []
  for (const [i, row] of rows.entries()) {
    for (const [j, key] of [...row].entries()) {
      const isLeft = j < [6, 5, 5, 5][i]
      const base = resolve(map, key, none)!
      expect(isLeft ? base <= 62 : base >= 63).toBe(true)
      const shifted = resolve(map, key, both)!
      expect(resolve(map, key, isLeft ? left : right)).toBe(shifted)
      expect(resolve(map, key, isLeft ? right : left)).toBe(base)
      if (shifted === base) continue
      expect(isLeft ? shifted < 42 : shifted > 88).toBe(true)
      outer.push(shifted)
    }
  }
  expect(outer.sort((a, b) => a - b)).toEqual(pitches.filter((n) => n < 42 || n > 88))
  expect(resolve(map, ' ', both)).toBeUndefined()
})
test('all 88 × 47 rebindings keep both layers unique and the displayed modifiers playable', () => {
  const map = defaults()
  for (const pitch of pitches)
    for (const key of keys) {
      const next = rebind(map, pitch, key)
      if (!valid(next) || next.notes[pitch - 21] !== key)
        throw Error('invalid ' + pitch + ' ' + key)
      for (const n of pitches) {
        const b = binding(next, n)
        const modifiers = b.shift === 'ShiftLeft' ? left : b.shift === 'ShiftRight' ? right : none
        if (resolve(next, b.key, modifiers) !== n) throw Error('round trip ' + n)
      }
    }
  expect(map).toEqual(defaults())
  expect(() => rebind(map, 70, '&')).toThrow()
})
test('cross-hand rebinding uses the Shift on the new physical side', () => {
  const map = rebind(defaults(), 21, 'j')
  expect(sequence(map, [21, 67, 91])).toBe('RShift+j j LShift+`')
  expect(resolve(map, 'j', left)).toBe(67)
  expect(resolve(map, 'j', right)).toBe(21)
  expect(valid({ layout: 'hands', notes: Array(88).fill('x') })).toBe(false)
  expect(migrateMapping(JSON.parse(JSON.stringify(map)))).toEqual(map)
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
  const old = [...keys.slice(0, 44), ...keys.slice(4), keys[3]]
  expect(migrateMapping(old)).toEqual(defaults())
  const custom = rebind({ layout: 'classic', notes: old }, 60, '/').notes
  custom[0] = ' '
  custom[50] = ' '
  const migrated = migrateMapping(custom)!
  expect(valid(migrated)).toBe(true)
  expect(migrated.notes).not.toContain(' ')
  expect(migrated.layout).toBe('classic')
  expect(resolve(migrated, '/', none)).toBe(60)
  for (const n of pitches) {
    const b = binding(migrated, n)
    for (const shifts of [left, right, both])
      expect(resolve(migrated, b.key, b.shift ? shifts : none)).toBe(n)
  }
  custom.forEach((k, i) => {
    if (k !== ' ') expect(migrated.notes[i]).toBe(k)
  })
  expect(migrateMapping(migrated)).toEqual(migrated)
  expect(migrateMapping(Array(88).fill(' '))).toBeUndefined()
})

import { firstHighlight, timeline, practiceGroups, tileWidth } from '../src/timeline'
test('opposite lanes pair within 80ms without chaining or merging same-hand runs', () => {
  const notes = [
    [60, 0],
    [48, 80],
    [61, 90],
    [62, 100],
    [49, 181],
    [50, 181],
    [63, 181],
  ].map(([pitch, at]) => ({ pitch, at }))
  expect(practiceGroups(notes).map((g) => g.start)).toEqual([0, 0, 2, 3, 4, 4, 4])
  const x = timeline(notes)
  expect(x[4]).toBe(x[6])
  expect(x[5] - x[4]).toBeGreaterThan(tileWidth)
  expect(x[3] - x[2]).toBeGreaterThan(tileWidth)
})

test('fast attacks overlap briefly and expire together at any playback speed', () => {
  const notes = [0, 0, 40, 80, 80].map((at) => ({ at, pitch: 60 }))
  expect(firstHighlight(notes, 4, 100, 1)).toBe(0)
  expect(firstHighlight(notes, 4, 150, 1)).toBe(2)
  expect(firstHighlight(notes, 4, 250, 1)).toBe(3)
  expect(firstHighlight(notes, 4, 250, 2)).toBe(0)
})
