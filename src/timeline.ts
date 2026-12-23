type Note = { pitch: number; at: number }
export const tileWidth = 68
export const low = (pitch: number) => pitch < 60

// Both lanes share an elastic clock. Expand dense passages only where keys collide.
export function timeline(notes: Note[]) {
  const x: number[] = []
  const free = [0, 0]
  let origin = 0
  for (let i = 0; i < notes.length;) {
    let end = i + 1
    while (end < notes.length && notes[end].at === notes[i].at) end++
    if (i) origin += Math.min(220, Math.max(4, (notes[i].at - notes[i - 1].at) * 0.22))
    for (let j = i; j < end; j++) origin = Math.max(origin, free[+low(notes[j].pitch)])
    const next = [origin, origin]
    for (let j = i; j < end; j++) {
      const lane = +low(notes[j].pitch)
      x.push(next[lane])
      next[lane] += tileWidth + 3
      free[lane] = next[lane] + 6
    }
    origin = Math.max(...next) - tileWidth - 3
    i = end
  }
  return x
}

// Group exact chords and a nearby opposite-hand onset. Never chain a fast run.
export function practiceGroups(notes: Note[]) {
  const groups: { start: number; end: number }[] = []
  for (let start = 0; start < notes.length;) {
    let end = start
    const pitches = new Set<number>()
    const chord = () => {
      const at = notes[end].at
      while (end < notes.length && notes[end].at === at) pitches.add(notes[end++].pitch)
    }
    chord()
    if (end < notes.length && notes[end].at - notes[start].at <= 80) {
      const lane = low(notes[start].pitch)
      let opposite = [...pitches].every((n) => low(n) === lane)
      for (let j = end; j < notes.length && notes[j].at === notes[end].at; j++)
        if (low(notes[j].pitch) === lane) opposite = false
      if (opposite) chord()
    }
    const group = { start, end }
    while (groups.length < end) groups.push(group)
    start = end
  }
  return groups
}

// Keep fast attacks visible for 140 ms of listening time, without anticipating notes.
export function firstHighlight(notes: Note[], index: number, time: number, rate: number) {
  const cutoff = Math.min(notes[index].at, time - 140 * rate)
  while (index > 0 && notes[index - 1].at >= cutoff) index--
  return index
}
