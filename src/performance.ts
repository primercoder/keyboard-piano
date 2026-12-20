import { binding } from './mapping'

// Times are milliseconds on the original performance clock, independent of playback speed.
export type Stroke = {
  pitch: number
  at: number
  off: number
  velocity?: number
  ringUntil?: number
  key?: string
  shift?: boolean
}
export type Piece = {
  title: string
  author: string
  kind: string
  notes: Stroke[]
  length: number
  created?: number
}
export function score(
  title: string,
  author: string,
  kind: string,
  notes: Stroke[],
  minimum = 0,
): Piece {
  const length = notes.reduce((max, n) => Math.max(max, n.ringUntil ?? n.off), minimum)
  return { title, author, kind, notes, length }
}
export function position(notes: Stroke[], time: number) {
  let lo = 0,
    hi = notes.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (notes[mid].at <= time) lo = mid + 1
    else hi = mid
  }
  return Math.max(0, lo - 1)
}

export class Take {
  readonly notes: Stroke[] = []
  private held = new Map<string, Stroke>()
  private sustained: Stroke[] = []
  private origin?: number
  constructor(
    private map: string[],
    private pedal: boolean,
  ) {}
  elapsed(now: number) {
    return now - (this.origin ?? now)
  }
  down(id: string, pitch: number, now: number, shift?: boolean) {
    if (this.held.has(id)) return
    this.origin ??= now
    const at = this.elapsed(now)
    const b = binding(this.map, pitch)
    const n = { pitch, at, off: at, key: b.key, shift: shift ?? b.shift }
    this.notes.push(n)
    this.held.set(id, n)
  }
  up(id: string, now: number) {
    const n = this.held.get(id)
    if (!n) return
    n.off = Math.max(n.at + 1, this.elapsed(now))
    if (this.pedal) this.sustained.push(n)
    this.held.delete(id)
  }
  sustain(on: boolean, now: number) {
    this.pedal = on
    if (!on) {
      for (const n of this.sustained) n.ringUntil = Math.max(n.off, this.elapsed(now))
      this.sustained = []
    }
  }
  releaseAll(now: number) {
    for (const id of this.held.keys()) this.up(id, now)
    const pedal = this.pedal
    this.sustain(false, now)
    this.pedal = pedal
  }
  finish(now: number, created = Date.now()): Piece | undefined {
    if (!this.notes.length) return
    this.releaseAll(now)
    const date = new Date(created)
    const name =
      '创作 ' +
      [date.getMonth() + 1, date.getDate()].map((v) => String(v).padStart(2, '0')).join('.') +
      ' ' +
      date.toTimeString().slice(0, 8)
    return { ...score(name, '我的创作', '原创', this.notes, this.elapsed(now)), created }
  }
}
