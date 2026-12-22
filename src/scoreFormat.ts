import type { Piece, Stroke } from './performance'
export type Entry = { id: string; piece: Piece; raw: string; supersedes: string[] }
const bounded = (s: unknown, n: number) =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= n
export function decodeScore(raw: string): Entry {
  const { format, id, title, author, kind, notes, length, supersedes } = JSON.parse(raw)
  if (
    format !== 'pianora-1' ||
    typeof id !== 'string' ||
    !/^[a-z0-9-]{1,64}$/.test(id) ||
    !bounded(title, 100) ||
    !bounded(author, 100) ||
    !bounded(kind, 32) ||
    !Array.isArray(notes) ||
    !notes.length ||
    notes.length > 50000 ||
    !Number.isFinite(length) ||
    length <= 0 ||
    length > 3600000
  )
    throw Error('无效曲谱格式')
  let last = -1
  const strokes: Stroke[] = notes.map((row, i) => {
    if (!Array.isArray(row) || row.length < 3 || row.length > 5) throw Error('音符格式错误')
    const [pitch, at, off, velocity = 100, ringUntil = off] = row
    if (
      !row.every(Number.isFinite) ||
      !Number.isInteger(pitch) ||
      pitch < 21 ||
      pitch > 108 ||
      at < 0 ||
      at < last ||
      off <= at ||
      ringUntil < off ||
      ringUntil > length ||
      velocity < 1 ||
      velocity > 127 ||
      (i >= 128 && at - notes[i - 128][1] < 1000)
    )
      throw Error('音符或时间戳无效 · ' + title)
    last = at
    return { pitch, at, off, velocity, ringUntil }
  })
  return {
    id,
    piece: { title, author, kind, notes: strokes, length },
    raw,
    supersedes: Array.isArray(supersedes)
      ? supersedes.filter((v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v))
      : [],
  }
}
