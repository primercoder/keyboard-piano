import { score, type Piece } from './performance'
import first from './scores/moonlight1.json'
import second from './scores/moonlight2.json'
import third from './scores/moonlight3.json'

// Notes use scientific pitch notation. The suffix after ":" is duration in beats.
export function parse(score: string) {
  let beat = 0
  return score
    .trim()
    .split(/\s+/)
    .map((token) => {
      const match = /^([A-G])(#?)(\d)(?::([\d.]+))?$/.exec(token)
      if (!match) throw Error(token)
      const [, tone, sharp, oct, length] = match
      const pitch = 12 * (Number(oct) + 1) + 'C D EF G A B'.indexOf(tone) + Number(!!sharp)
      const duration = Number(length ?? 1)
      const event = { pitch, duration, beat }
      beat += duration
      return event
    })
}
const elise = 'E5 D#5 E5 D#5 E5 B4 D5 C5 A4:3 C4 E4 A4 B4:3 E4 G#4 B4 C5:3 E4'
const eliseEnding = 'E5 D#5 E5 D#5 E5 B4 D5 C5 A4:3 C4 E4 A4 B4:3 E4 C5 B4 A4'
const bridge =
  'B4 C5 D5 E5:3 G4 F5 E5 D5:3 F4 E5 D5 C5:3 E4 D5 C5 B4:3 E4 E5 E4 E5 E4 E5 D#5 E5 D#5'
const joy = 'E4 E4 F4 G4 G4 F4 E4 D4 C4 C4 D4 E4'
const star = 'G4 G4 F4 F4 E4 E4 D4:2'
const twinkle = 'C4 C4 G4 G4 A4 A4 G4:2 F4 F4 E4 E4 D4 D4 C4:2'
const canon = 'F#5:2 E5:2 D5:2 C#5:2 B4:2 A4:2 B4:2 C#5:2 D5:2 C#5:2 B4:2 A4:2 G4:2 F#4:2 G4:2 E4:2'
const green =
  'A3 C4:2 D4 E4:1.5 F4:0.5 E4 D4:2 B3 G3:1.5 A3:0.5 B3 C4:2 A3 A3:1.5 G#3:0.5 A3 B3:2 G#3 E3:2'
const spring = 'E5 G#5 G#5 G#5 F#5:0.5 E5:0.5 B5:2 B5 A5:0.5 G#5:0.5 G#5 G#5 F#5:0.5 E5:0.5 B5:2'
const songsData: [string, string, number, string][] = [
  [
    '致爱丽丝',
    '路德维希·范·贝多芬',
    152,
    `${elise} E5 D#5 ${eliseEnding}:3 ${bridge} ${elise} E5 D#5 ${eliseEnding}:6`,
  ],
  [
    'D 大调卡农',
    '约翰·帕赫贝尔',
    84,
    `${canon} D4 F#4 A4 G4 F#4 D4 F#4 E4 D4 B3 D4 A4 G4 B3 A3 G3 F#3 D3 E3 C#4 D4 F#4 A4 A3 B3 G3 A3 F#4 D4 D5 C#5 B4 ${canon} D4:4`,
  ],
  [
    '欢乐颂',
    '路德维希·范·贝多芬',
    104,
    `${joy} E4:1.5 D4:0.5 D4:2 ${joy} D4:1.5 C4:0.5 C4:2 D4 D4 E4 C4 D4 E4:0.5 F4:0.5 E4 C4 D4 E4:0.5 F4:0.5 E4 D4 C4 D4 G3:2 ${joy} D4:1.5 C4:0.5 C4:2`,
  ],
  ['小星星', '法国民谣', 96, `${twinkle} ${star} ${star} ${twinkle}`],
  [
    '绿袖子',
    '英格兰民谣',
    112,
    `${green} ${green.replace('B3:2 G#3 E3:2', 'B3:1.5 G#3:0.5 A3 A3:3')}`,
  ],
  [
    '四季 · 春',
    '安东尼奥·维瓦尔第',
    120,
    `${spring} A5:0.5 G#5:0.5 A5 B5 G#5:2 F#5:2 E5:3 ${spring} A5:0.5 G#5:0.5 A5 B5 G#5:2 F#5:2 E5:4`,
  ],
  [
    '新世界交响曲 · 归家',
    '安东宁·德沃夏克',
    72,
    'E4:1.5 G4:0.5 G4:2 E4:1.5 D4:0.5 C4:2 D4:1.5 E4:0.5 G4:1.5 E4:0.5 D4:4 E4:1.5 G4:0.5 G4:2 E4:1.5 D4:0.5 C4:2 D4:1.5 E4:0.5 D4:1.5 C4:0.5 C4:4 A4:1.5 C5:0.5 C5:2 B4:1.5 G4:0.5 A4:2 A4:1.5 C5:0.5 B4:1.5 G4:0.5 A4:4 E4:1.5 G4:0.5 G4:2 E4:1.5 D4:0.5 C4:2 D4:1.5 E4:0.5 D4:1.5 C4:0.5 C4:4',
  ],
  [
    '生日快乐',
    '帕蒂·希尔 / 米尔德里德·希尔',
    94,
    'G3:0.75 G3:0.25 A3 G3 C4 B3:2 G3:0.75 G3:0.25 A3 G3 D4 C4:2 G3:0.75 G3:0.25 G4 E4 C4 B3 A3 F4:0.75 F4:0.25 E4 C4 D4 C4:3',
  ],
]

const shortPieces = songsData.map(([title, author, bpm, text]) => {
  const unit = 60000 / bpm
  const parsed = parse(text)
  const last = parsed[parsed.length - 1]
  return score(
    title,
    author,
    '简易版',
    parsed.map((n) => ({
      pitch: n.pitch,
      at: n.beat * unit,
      off: (n.beat + n.duration * 0.91) * unit,
    })),
    (last.beat + last.duration) * unit,
  )
})
function arrangement(title: string, author: string, kind: string, rows: number[][]) {
  return score(
    title,
    author,
    kind,
    rows.map(([pitch, at, off, velocity]) => ({ pitch, at, off, velocity })),
  )
}
const names = ['第一乐章', '第二乐章', '第三乐章']
const sonata = [first, second, third].map((rows, i) =>
  arrangement('月光奏鸣曲 · ' + names[i], '路德维希·范·贝多芬', '完整乐章', rows),
)
const local = import.meta.glob<number[][]>('./local-scores/summer.json', {
  eager: true,
  import: 'default',
})
const extras = Object.values(local).map((data) =>
  arrangement('菊次郎的夏天 · Summer', '久石让', '练习编配', data),
)
export const songs: Piece[] = [shortPieces[0], ...extras, ...sonata, ...shortPieces.slice(1)]

// Stable identifiers let a separately released score replace its bundled edition.
export const builtins = new Map<string, Piece>()
const ids = [
  'elise',
  'canon',
  'ode-to-joy',
  'twinkle',
  'greensleeves',
  'spring',
  'going-home',
  'birthday',
]
shortPieces.forEach((piece, i) => builtins.set(ids[i], piece))
sonata.forEach((piece, i) => builtins.set('moonlight-' + (i + 1), piece))
extras.forEach((piece) => builtins.set('summer-local', piece))
