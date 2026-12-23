import { firstHighlight, timeline, practiceGroups, low, tileWidth } from './timeline'
import { choiceMenu } from './menu'
import {
  createElement,
  Download,
  ArrowUpFromLine,
  ExternalLink,
  RefreshCw,
  FolderOpen,
  Moon,
  Sun,
  Pencil,
  Trash2,
  Minus,
  Plus,
  NotebookPen,
  Piano as PianoIcon,
  Music2,
  ListMusic,
  Keyboard,
  CircleHelp,
  Volume2,
  VolumeX,
  SkipBack,
  SkipForward,
  Play,
  Pause,
  ChevronDown,
  Repeat,
  Copy,
  Maximize2,
  X,
  ArrowBigUp,
  ArrowBigLeft,
  ArrowBigRight,
  Metronome,
  AudioLines,
  Check,
  RotateCcw,
  Search,
  MousePointerClick,
  Lightbulb,
  SlidersHorizontal,
  type IconNode,
} from 'lucide'
import {
  pitches,
  binding,
  fromCode,
  secondary,
  assigned,
  hand,
  type Modifier,
  keys,
  rows,
  resolve,
  migrateMapping,
  rebind,
  defaults,
  noteName,
  isBlack,
  sequence,
} from './mapping'
import { landscape } from './scene'
import { invoke, isTauri } from '@tauri-apps/api/core'
import { exportWav, filename } from './export'
import { refreshLibrary, importPack, libraryDir, libraryNotice } from './library'
import { songs, bundledFiles } from './songs'
import { Piano } from './sound'
import './style.css'
import './studio.css'
import { Take, position, type Piece } from './performance'
import { startGuide, shortcutHints } from './guide'
import { ScoreStrip } from './strip'
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const icon = (name: IconNode, size = 19) =>
  createElement(name, { width: size, height: size, 'stroke-width': 1.85, 'aria-hidden': 'true' })
    .outerHTML
const arrows = {
  Shift: icon(ArrowBigUp, 15),
  ShiftLeft: icon(ArrowBigLeft, 15),
  ShiftRight: icon(ArrowBigRight, 15),
}
const shiftName = { Shift: 'Shift', ShiftLeft: '左 Shift', ShiftRight: '右 Shift' }
const shiftSymbol = { Shift: '⇧', ShiftLeft: '⇦', ShiftRight: '⇨' }
const arrow = (shift?: Modifier) => (shift ? arrows[shift] : '')
const keyLabel = ({ key, shift }: ReturnType<typeof binding>) =>
  (shift ? shiftName[shift] + ' + ' : '') + pad(key)
const pad = (k: string) => k.toUpperCase()
const btn = (id: string, label: string, svg: IconNode, extra = '') =>
  `<button id="${id}" title="${label}" aria-label="${label}">${icon(svg)}${extra}</button>`
const switcher = (id: string, label: string, svg?: IconNode) =>
  `<button role="switch" aria-checked="false" id="${id}">${svg ? icon(svg) : ''}${label}<i></i></button>`
const read = (k: string) => localStorage.getItem('pianora.' + k)
const save = (k: string, v: unknown) => localStorage.setItem('pianora.' + k, JSON.stringify(v))
function initial() {
  try {
    const m = JSON.parse(read('mapping') ?? 'null')
    const restored = migrateMapping(m)
    if (restored) {
      if (Array.isArray(m)) save('mapping', restored)
      return restored
    }
  } catch {}
  return defaults()
}
let map = initial()
const piano = new Piano()
let startupError = ''
try {
  await refreshLibrary()
} catch (e) {
  startupError = '无法读取扩展曲库 · ' + String(e)
}
const lastSong = read('songTitle')
let songIndex = Math.max(
  0,
  songs.findIndex((s) => JSON.stringify(s.title) === lastSong),
)
let take: Take | undefined,
  ticker = 0
let song = songs[songIndex] ?? songs[0],
  index = 0,
  playing = false,
  loop = false,
  follow = false,
  rate = 1
const clock = (sec: number) =>
  String(Math.floor(sec / 60)).padStart(2, '0') +
  ':' +
  String(Math.floor(sec % 60)).padStart(2, '0')
const $input = (id: string) => $<HTMLInputElement>('#' + id)
$('#app').innerHTML = `
<header><nav>
<div class="brand"><img src="/logo.svg" alt="">Pianora</div>
${btn('library', '曲库', ListMusic, '曲库')}${btn('works', '创作', NotebookPen, '创作')}${btn('mapping', '键位设置', Keyboard, '键位设置')}
<span class="rule"></span>
<div class="volume">${btn('mute', '静音', Volume2)}<input aria-label="音量" type="range" id="volume" min="0" max="100" value="78"></div>
<div class="extras">${btn('theme', '切换主题', Moon)}${btn('help', '使用帮助', CircleHelp)}</div>
</nav></header>
<main>
<section class="music">
<div class="hero">
<canvas aria-hidden="true"></canvas>
<div class="details">
<div class="title"><h1></h1><span>简易版</span></div>
<div id="author"></div>
<div class="takeInfo"><b></b><span id="recordTime"></span><kbd>Esc</kbd> 结束创作</div><div class="player">
${btn('prev', '上一首', SkipBack)}${btn('play', '播放示范', Play)}${btn('next', '下一首', SkipForward)}
<span class="rule"></span>
<button class="select" aria-label="播放速度" id="speed"><span></span>${icon(ChevronDown, 16)}</button>
${btn('loop', '单曲循环', Repeat)}
</div>
<div class="time"><span id="elapsed"></span><input aria-label="播放进度" type="range" min="0" step="0.01" value="0" id="seek"><span id="total"></span></div>
</div></div>
<div class="score">
<div class="tools">
<h2>${icon(Music2, 20)}按键谱</h2><span id="count"></span>
<div class="grow"></div>
${switcher('follow', '跟弹模式')}
<span class="rule"></span>
${btn('copy', '复制按键序列', Copy)}${btn('full', '查看完整曲谱', Maximize2)}
</div>
<div class="strip"><div id="track"></div></div><input id="scrollScore" type="range" step="any" min="0" aria-label="横向浏览按键谱">
</div>
</section>
<section class="instrument">
<div class="tools sound">
${icon(PianoIcon, 21)}<button class="select" aria-label="钢琴音色" id="preset"><span></span>${icon(ChevronDown, 16)}</button>
<span class="rule"></span>
<button id="sustain" aria-pressed="false" title="按住 Ctrl 延音，松开即释放">${icon(AudioLines)}延音踏板</button>
<div class="metro">${btn('met', '节拍器', Metronome, '节拍器')}
<div class="bpm">${btn('slower', '减慢', Minus)}<input id="tempo" type="number" aria-label="节拍速度" min="40" max="220"><small>BPM</small>${btn('faster', '加快', Plus)}</div></div>
<div class="grow"></div>
<div id="played"></div>
${switcher('pitchHints', '音名提示')}
${switcher('labels', '键位标注')}<span class="rule"></span>
<button role="switch" aria-checked="false" id="record"><b></b><span id="recordTitle">创作模式</span><i></i></button>
</div>
<div class="case"><div id="bed"></div></div>
<div class="legend">
<span id="shiftHint"></span>
<span id="pedalHint"><kbd>Ctrl</kbd>按住延音</span>
<span id="metHint"><kbd>空格</kbd>节拍器</span>
<span title="↑ → 加快，↓ ← 减慢"><kbd>←</kbd><kbd>→</kbd>调节拍速</span>
<div class="grow"></div><span>${icon(MousePointerClick, 16)} 点击演奏 · 右键修改键位</span>
</div>
</section>
</main>
<dialog></dialog><div id="toast" role="status"></div>`
const repaint = landscape($('canvas'))
function theme(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark)
  $('#theme').innerHTML = icon(dark ? Sun : Moon)
  $('#theme').setAttribute(
    'aria-label',
    ($('#theme').title = dark ? '切换浅色模式' : '切换深色模式'),
  )
  repaint()
}
theme(read('dark') === 'true')
$('#theme').onclick = () => {
  const dark = !document.documentElement.classList.contains('dark')
  theme(dark)
  save('dark', dark)
}
const dialog = $<HTMLDialogElement>('dialog')
let toastId = 0
function toast(s: string) {
  $('#toast').textContent = s
  $('#toast').classList.add('visible')
  clearTimeout(toastId)
  toastId = window.setTimeout(() => $('#toast').classList.remove('visible'), 2500)
}
function toggle(id: string, on: boolean) {
  $('#' + id).setAttribute('aria-checked', String(on))
}
function progress(input: HTMLInputElement) {
  input.style.setProperty('--p', (Number(input.value) / Number(input.max)) * 100 + '%')
}
const volume = $input('volume')
volume.value = read('volume') ?? '78'
function setVolume() {
  const v = Number(volume.value)
  piano.volume(v / 100)
  progress(volume)
  $('#mute').innerHTML = icon(v ? Volume2 : VolumeX)
  $('#mute').title = v ? '静音' : '取消静音'
  save('volume', v)
}
setVolume()
let previous = 78
$('#mute').onclick = () => {
  const v = Number(volume.value)
  if (v) previous = v
  volume.value = String(v ? 0 : previous)
  setVolume()
}
volume.oninput = setVolume
const preset = choiceMenu(
  $('#preset'),
  ['三角钢琴', '柔和钢琴', '明亮钢琴'],
  Number(read('tone')),
  icon(Check, 16),
  (i) => {
    piano.preset(i)
    save('tone', i)
  },
)
piano.preset(preset.selectedIndex)
const pedal = $('#sustain')
const pedalSources = new Set<string>()
function setPedal(source: string, pressed: boolean) {
  const wasDown = pedalSources.size > 0
  if (pressed) pedalSources.add(source)
  else pedalSources.delete(source)
  const down = pedalSources.size > 0
  if (down === wasDown) return
  piano.sustain = down
  take?.sustain(down, performance.now())
  pedal.setAttribute('aria-pressed', String(down))
  $('#pedalHint').classList.toggle('engaged', down)
}
shortcutHints(pedal, $('#met'))
let labels = read('labels') !== 'false',
  pitchHints = read('pitchHints') === 'true'
function switches() {
  toggle('labels', labels)
  toggle('pitchHints', pitchHints)
  $('.case').classList.toggle('with-pitches', pitchHints)
  $('#bed').classList.toggle('plain', !labels)
}
switches()
$('#pitchHints').onclick = () => {
  pitchHints = !pitchHints
  save('pitchHints', pitchHints)
  switches()
}
$('#labels').onclick = () => {
  labels = !labels
  save('labels', labels)
  switches()
}

const held = new Map<string, number>()
const pianoKey = (n: number) => $('#n' + n)
function renderKeys() {
  let w = 0
  $('#shiftHint').innerHTML =
    map.layout === 'hands'
      ? '<span id="leftShift"><kbd>左 Shift</kbd>⇦ 左手降音</span><span id="rightShift"><kbd>右 Shift</kbd>⇨ 右手升音</span>'
      : '<kbd>Shift</kbd>⇧ 切换高音'
  $('#bed').innerHTML = pitches
    .map((n) => {
      const black = isBlack(n),
        pos = black ? w - 0.315 : w++
      const b = binding(map, n)
      const label = keyLabel(b)
      return `<button tabindex="-1" id="n${n}" data-note="${n}" title="${noteName(n)} · ${label}" aria-label="${noteName(n)} ${label}" class="key ${black ? 'black' : 'white'} ${b.shift ?? ''}" style="left:${(pos / 52) * 100}%">
   <em aria-hidden="true" class="pitch">${noteName(n)}</em>
   <span>${arrow(b.shift)}${pad(b.key)}</span>${n % 12 === 0 ? `<small>${noteName(n)}</small>` : ''}</button>`
    })
    .join('')
  shiftState()
  highlight()
}
function highlight() {
  const actives = new Set(held.values())
  document.querySelectorAll<HTMLElement>('.down').forEach((el) => el.classList.remove('down'))
  actives.forEach((n) => pianoKey(n).classList.add('down'))
  $('#played').textContent = Array.from(actives, noteName).join('  ')
}
function press(id: string, n: number) {
  if (held.has(id)) return
  held.set(id, n)
  piano.play(id, n)
  if (take) {
    take.down(id, n, performance.now())
    const last = take.notes.length - 1
    const start = Math.max(0, last - 69)
    const recent = take.notes.slice(start)
    const x = timeline(recent)
    track.innerHTML = recent.map((note, i) => tile(note.pitch, start + i, x[i])).join('')
    track.lastElementChild?.classList.add('current')
    track.scrollLeft = track.scrollWidth
    $('#count').textContent = take.notes.length + ' 个音'
  }
  highlight()
  if (follow && !playing) {
    if (targets().some((i) => song.notes[i].pitch === n)) {
      matched.add(n)
      if (targets().length) {
        update(true)
        return
      }
      const nextGroup = groups[index].end
      if (nextGroup === song.notes.length) {
        seekTo(0)
        toast('完成一遍 · 从第一音继续跟弹')
      } else seekTo(nextGroup)
    } else {
      const current = document.querySelector<HTMLElement>('#track .current')
      if (!current) return
      current.classList.remove('miss')
      void current.offsetHeight
      current.classList.add('miss')
    }
  }
}
function release(id: string) {
  if (!held.delete(id)) return
  take?.up(id, performance.now())
  piano.stop(id)
  highlight()
}
const bed = $('#bed')
const pointerId = (e: PointerEvent) => 'pointer' + e.pointerId
function touch(e: PointerEvent) {
  const id = pointerId(e)
  const n = Number(
    document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-note]')?.dataset
      .note,
  )
  if (held.get(id) === n) return
  release(id)
  if (n) press(id, n)
}
bed.onpointerdown = (e) => {
  if (e.button !== 0) return
  tempo.blur()
  e.preventDefault()
  bed.setPointerCapture(e.pointerId)
  touch(e)
}
bed.onpointermove = (e) => {
  if (bed.hasPointerCapture(e.pointerId)) touch(e)
}
bed.onpointerup = bed.onlostpointercapture = bed.onpointercancel = (e) => release(pointerId(e))
bed.oncontextmenu = (e) => {
  e.preventDefault()
  const n = Number((e.target as HTMLElement).closest<HTMLElement>('[data-note]')?.dataset.note)
  if (n && !take) openMapping(n)
}
const shifts = new Set<string>()
const windowsDesktop = isTauri() && navigator.platform.startsWith('Win')
let shiftRevision = 0
let shiftTimer = 0
function monitorShifts() {
  const revision = ++shiftRevision
  clearTimeout(shiftTimer)
  if (!windowsDesktop || !shifts.size) return
  async function check() {
    const mask = await invoke<number>('shift_mask').catch(() => undefined)
    if (revision !== shiftRevision || mask === undefined) return
    if (!(mask & 1)) shifts.delete('ShiftLeft')
    if (!(mask & 2)) shifts.delete('ShiftRight')
    shiftState()
    if (shifts.size) shiftTimer = window.setTimeout(check, 32)
  }
  shiftTimer = window.setTimeout(check, 16)
}
function shiftState() {
  const left = shifts.has('ShiftLeft'),
    right = shifts.has('ShiftRight')
  $('#shiftHint').classList.toggle('engaged', map.layout === 'classic' && (left || right))
  document.querySelector('#leftShift')?.classList.toggle('engaged', left)
  document.querySelector('#rightShift')?.classList.toggle('engaged', right)
  bed.classList.toggle('shift-left', left)
  bed.classList.toggle('shift-right', right)
}
let editKey: ((key: string) => void) | undefined
window.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || document.querySelector('#guide')) return
  if (!dialog.open && e.key === 'Escape' && take) {
    e.preventDefault()
    finishTake()
    return
  }
  if (e.metaKey || e.altKey || e.isComposing) return
  const k = fromCode(e.code)
  if (dialog.open) {
    if (editKey && !e.ctrlKey) {
      if (e.code === 'Space') {
        e.preventDefault()
        $('#hint').textContent = '空格用于启停节拍器，请选择其他键位。'
      } else if (k) {
        e.preventDefault()
        if (!e.repeat) editKey(k)
      }
    }
    return
  }
  if (e.target === tempo && document.activeElement === tempo) {
    if (e.code === 'Space' || e.key === 'Escape' || (!e.ctrlKey && e.code.startsWith('Key')))
      tempo.blur()
    else return
  }
  if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
    e.preventDefault()
    if (!e.repeat) setPedal(e.code, true)
    return
  }
  if (e.code === 'Space') {
    e.preventDefault()
    if (!e.repeat) toggleMet()
    return
  }
  if (
    e.code === 'ArrowUp' ||
    e.code === 'ArrowRight' ||
    e.code === 'ArrowDown' ||
    e.code === 'ArrowLeft'
  ) {
    e.preventDefault()
    setTempo(bpm + (e.code === 'ArrowUp' || e.code === 'ArrowRight' ? 1 : -1))
    return
  }
  if (e.code.startsWith('Shift')) {
    const overlap = shifts.size === 1 && !shifts.has(e.code)
    shifts.add(e.code)
    if (overlap) monitorShifts()
    shiftState()
  }
  if (!k) return
  e.preventDefault()
  const pitch = resolve(map, k, shifts)
  if (!e.repeat && pitch !== undefined) press(e.code, pitch)
})
window.addEventListener('keyup', (e) => {
  if (pedalSources.has(e.code)) setPedal(e.code, false)
  if (e.code.startsWith('Shift')) {
    const overlap = shifts.size === 2
    shifts.delete(e.code)
    if (overlap || !shifts.size) monitorShifts()
    shiftState()
  }
  release(e.code)
})
function clearHands(resetModifiers = true) {
  take?.releaseAll(performance.now())
  for (const id of held.keys()) if (!id.startsWith('demo')) held.delete(id)
  if (resetModifiers) {
    shifts.clear()
    monitorShifts()
    shiftState()
    for (const source of pedalSources) setPedal(source, false)
  }
  highlight()
  piano.releaseHands()
}
window.addEventListener('blur', () => {
  clearHands()
  if (playing) run()
  stopMet()
})

const track = $('#track'),
  seek = $input('seek')
let positions = timeline(song.notes)
let groups = practiceGroups(song.notes)
const matched = new Set<number>()
let firstLit = 0
function targets() {
  if (!follow) {
    const first = firstHighlight(song.notes, index, time, rate)
    let end = index + 1
    while (end < song.notes.length && song.notes[end].at === song.notes[index].at) end++
    return Array.from({ length: end - first }, (_, i) => first + i)
  }
  const { start, end } = groups[index]
  const pending: number[] = []
  for (let i = start; i < end; i++) if (!matched.has(song.notes[i].pitch)) pending.push(i)
  return pending
}
const strip = new ScoreStrip(
  track,
  $input('scrollScore'),
  (i) => tile(song.notes[i].pitch, i),
  () => playing,
  (i) => seekTo(i, false),
)
let time = 0,
  start = 0,
  scheduler = 0,
  next = 0
function tile(n: number, i: number, x = positions[i]) {
  const b = binding(map, n)
  const at = (take?.notes ?? song.notes)[i].at
  const when = clock(at / 1000) + '.' + String(Math.floor(at) % 1000).padStart(3, '0')
  return `<button class="tile" style="left:${x}px" data-lane="${low(n) ? 'low' : 'high'}" data-i="${i}" title="第 ${i + 1} 音 · ${when} · ${keyLabel(b)}"><b>${arrow(b.shift)}${pad(b.key)}</b><small>${noteName(n)}</small></button>`
}
function renderScore() {
  $('h1').textContent = song.title
  $('h1').title = song.title
  $('.title span').textContent = song.kind
  $('#author').textContent = song.author
  seek.max = String(song.length)
  $('#total').textContent = clock(song.length / 1000 / rate)
  strip.reset(positions, index)
  update(true)
}
function showTime() {
  seek.value = String(time)
  progress(seek)
  $('#elapsed').textContent = clock(time / 1000 / rate)
}
function update(force = false) {
  showTime()
  $('#count').textContent = `${index + 1} / ${song.notes.length}`
  const pending = targets()
  firstLit = pending[0]
  strip.show(index, force, pending)
  if (dialog.open) markSheet(pending)
  document.querySelectorAll('.target').forEach((el) => el.classList.remove('target'))
  if (follow) for (const i of pending) pianoKey(song.notes[i].pitch).classList.add('target')
}
function markSheet(pending: number[]) {
  document.querySelectorAll('#sheet .current').forEach((el) => el.classList.remove('current'))
  for (const i of pending)
    document.querySelector('#sheet [data-i="' + i + '"]')?.classList.add('current')
}
function seekTo(i: number, force = true, ms = song.notes[i].at) {
  const resume = playing
  pause()
  matched.clear()
  index = follow ? groups[i].start : i
  time = follow ? song.notes[index].at : ms
  update(force)
  if (resume) play()
}
seek.oninput = () => {
  const at = Number(seek.value)
  seekTo(position(song.notes, at), true, at)
}
function setFollow(on: boolean) {
  matched.clear()
  if (on) {
    pause()
    index = groups[index].start
    time = song.notes[index].at
  }
  follow = on
  toggle('follow', follow)
  update(true)
}
$('#follow').onclick = () => {
  setFollow(!follow)
  if (follow) toast('弹完所有亮起的琴键后自动前进，双手顺序不限')
}
function choose(piece: Piece) {
  pause()
  song = piece
  matched.clear()
  positions = timeline(song.notes)
  groups = practiceGroups(song.notes)
  songIndex = songs.indexOf(piece)
  if (songIndex >= 0) save('songTitle', piece.title)
  index = time = 0
  renderScore()
}
function skip(step: number) {
  const list = song.created ? works : songs
  const current = song.created ? list.indexOf(song) : songIndex
  choose(list[(current + step + list.length) % list.length])
}
$('#prev').onclick = () => skip(-1)
$('#next').onclick = () => skip(1)
const speeds = [0.5, 0.75, 1, 1.25, 1.5, 2]
choiceMenu(
  $('#speed'),
  speeds.map((n) => (Number.isInteger(n) ? n.toFixed(1) : n) + '×'),
  2,
  icon(Check, 16),
  (i) => {
    const resume = playing
    pause()
    rate = speeds[i]
    $('#total').textContent = clock(song.length / 1000 / rate)
    update()
    if (resume) play()
  },
)
$('#loop').onclick = () => {
  loop = !loop
  $('#loop').setAttribute('aria-pressed', String(loop))
}
const demo = new Set<number>()
function pause() {
  if (!playing) return
  playing = false
  clearInterval(scheduler)
  for (const i of demo) {
    piano.stop('demo' + i, true)
    held.delete('demo' + i)
  }
  demo.clear()
  highlight()
  $('#play').innerHTML = icon(Play, 23)
  $('#play').setAttribute('aria-label', ($('#play').title = '播放示范'))
}
function play() {
  if (follow) setFollow(false)
  piano.unlock()
  if (time >= song.length) seekTo(0)
  playing = true
  $('#play').innerHTML = icon(Pause, 22)
  $('#play').setAttribute('aria-label', ($('#play').title = '暂停'))
  // Reconstruct voices held across a seek, including the tail of the pedal.
  next = 0
  start = piano.now - time / (1000 * rate)
  update(true)
  // Audio must keep getting scheduled when the webview stops painting.
  scheduler = window.setInterval(run, 25)
  run()
}
function run() {
  time = Math.max(0, (piano.now - start) * 1000 * rate)
  if (time >= song.length) {
    pause()
    seekTo(0, false)
    if (loop) play()
    return
  }
  const notes = song.notes
  const lookahead = document.hidden || !document.hasFocus() ? 1800 : 160
  while (next < notes.length && notes[next].at <= time + lookahead * rate) {
    const n = notes[next],
      end = n.ringUntil ?? n.off
    if (end > time) {
      piano.play(
        'demo' + next,
        n.pitch,
        Math.max(piano.now, start + n.at / (1000 * rate)),
        start + end / (1000 * rate),
        n.velocity,
      )
      demo.add(next)
    }
    next++
  }
  let changed = false
  for (const j of demo) {
    const n = notes[j],
      id = 'demo' + j
    if (n.at <= time && time < n.off) {
      if (!held.has(id)) {
        held.set(id, n.pitch)
        changed = true
      }
    } else if (held.delete(id)) changed = true
    if ((n.ringUntil ?? n.off) <= time) demo.delete(j)
  }
  if (changed) highlight()
  const i = position(notes, time)
  if (i !== index || firstHighlight(notes, i, time, rate) !== firstLit) {
    index = i
    update()
  } else showTime()
}
document.addEventListener('visibilitychange', () => {
  if (playing) run()
})
$('#play').onclick = () => (playing ? pause() : play())
renderKeys()
renderScore()
const samplesReady = piano.load().then((count) => {
  document.body.dataset.samples = String(30 - count)
  if (count) toast('部分采样不可用，已启用合成音补足')
})

function modal(title: string, content: string, wide = false) {
  clearHands()
  dialog.scrollTop = 0
  dialog.className = wide ? 'wide' : ''
  dialog.innerHTML = `<div class="modalTitle"><h2>${escapeText(title)}</h2>${btn('close', '关闭', X)}</div><div class="content">${content}</div>`
  $('#close').onclick = () => dialog.close()
  dialog.showModal()
}
dialog.onclose = () => {
  editKey = undefined
}
dialog.onclick = (e) => {
  if (e.target !== dialog) return
  const box = dialog.getBoundingClientRect()
  if (
    e.clientX < box.left ||
    e.clientX > box.right ||
    e.clientY < box.top ||
    e.clientY > box.bottom
  )
    dialog.close()
}
const exportButton = (i = 0) =>
  `<button class="audioExport" data-export="${i}" title="导出音频" aria-label="导出音频">${icon(ArrowUpFromLine, 17)}</button>`
function showExport(piece: Piece, back: () => void) {
  const desktop = isTauri()
  modal(
    '导出音频',
    `
  <section class="exportCard">${icon(AudioLines, 28)}<div><strong>${escapeText(filename(piece.title))}.wav</strong>
  <small>${preset.value} · ${rate}× · ${clock(piece.length / 1000 / rate + 2.35)}</small></div></section>
  <p>WAV · 44.1 kHz · 16 位立体声</p>
  <div class="packBar"><strong>保存位置</strong>${desktop ? '<button id="pickFolder">' + icon(FolderOpen, 16) + '选择目录</button>' : ''}</div>
  <div class="path" id="folder">${desktop ? '正在读取下载目录…' : '浏览器下载目录'}</div>
  <progress id="renderProgress" max="1" value="0" hidden></progress>
  <p id="exportStatus" role="status">保留演奏力度、延音和混响。静音和节拍器不影响导出。</p>
  <footer><button id="back">返回</button><button class="primary" id="saveWav">导出 WAV</button></footer>`,
  )
  const saveButton = $input('saveWav'),
    folder = $('#folder'),
    pick = $input('pickFolder')
  const bar = $<HTMLProgressElement>('#renderProgress'),
    status = $('#exportStatus'),
    previous = $('#back')
  const controller = new AbortController()
  previous.onclick = back
  if (desktop) {
    saveButton.disabled = pick.disabled = true
    invoke<string>('downloads')
      .then((dir) => {
        folder.textContent = dir
        saveButton.disabled = pick.disabled = false
      })
      .catch((e) => (status.textContent = String(e)))
    pick.onclick = async () => {
      pick.disabled = saveButton.disabled = true
      try {
        const dir = await invoke<string | null>('choose_directory')
        if (dir) folder.textContent = dir
      } catch (e) {
        status.textContent = String(e)
      } finally {
        pick.disabled = saveButton.disabled = false
      }
    }
  }
  saveButton.onclick = async () => {
    const cancel = () => controller.abort()
    dialog.addEventListener('close', cancel, { once: true })
    previous.textContent = '取消导出'
    previous.onclick = () => controller.abort()
    saveButton.disabled = true
    if (pick) pick.disabled = true
    bar.value = 0
    bar.hidden = false
    status.textContent = '正在准备钢琴采样…'
    try {
      await samplesReady
      const path = await exportWav(
        piano,
        piece,
        rate,
        preset.selectedIndex,
        controller.signal,
        (v) => {
          bar.value = v
          status.textContent = '正在渲染 · ' + Math.round(v * 100) + '%'
        },
      )
      status.textContent = '已导出 · ' + path
      saveButton.textContent = '完成'
      saveButton.onclick = () => dialog.close()
    } catch (e) {
      status.textContent = controller.signal.aborted ? '已取消导出' : '导出失败 · ' + String(e)
      if (pick) pick.disabled = false
      if (controller.signal.aborted) saveButton.hidden = true
    } finally {
      dialog.removeEventListener('close', cancel)
      previous.textContent = '返回'
      previous.onclick = back
      bar.hidden = true
      saveButton.disabled = false
    }
  }
}
function storageSection() {
  return `<details class="packHelp"><summary>${icon(FolderOpen, 16)}存储位置</summary><div class="locations"></div></details>`
}
function setupLocations(personal: boolean) {
  const details = $<HTMLDetailsElement>('.packHelp')
  const area = $('.locations')
  function entry(label: string, path: string, description: string, folder?: string) {
    const section = document.createElement('section')
    section.className = 'path'
    section.innerHTML = `<strong>${label}</strong><div>${escapeText(path)}</div>${description}`
    if (folder) {
      const button = document.createElement('button')
      button.innerHTML = icon(FolderOpen, 16) + '打开目录'
      button.onclick = () => void invoke('open_storage', { folder }).catch((e) => toast(String(e)))
      section.querySelector('strong')!.append(button)
    }
    area.append(section)
  }
  details.ontoggle = async () => {
    if (!details.open || area.childElementCount) return
    const format = '音符依次记录 MIDI 音高、按下和松开时间（毫秒）、力度和可选的延音时间。'
    if (!isTauri()) {
      entry(
        '浏览器本地存储',
        personal ? 'pianora.works' : 'pianora.library.v1',
        personal
          ? '每个作品保存音高与毫秒时间戳。'
          : '导入的曲谱保存在此键中。内置曲谱随程序加载。' + format,
      )
      const preview = document.createElement('pre')
      preview.textContent = JSON.stringify(personal ? works : songs, null, 2)
      area.append(preview)
      return
    }
    try {
      if (personal) {
        const path = await mirrorWorks()
        entry(
          '创作 · works.json',
          path,
          '作品保存在本机应用存储中。此 JSON 副本自动同步，可复制备份。修改副本不会改变作品。',
          'works',
        )
      } else {
        if (libraryDir)
          entry(
            '导入曲库 · 手动安装目录',
            libraryDir,
            '解压曲包中的 JSON 到此处后刷新曲库。优先使用自定义曲谱，已更新的旧版官方谱除外。',
            'library',
          )
        const path = await invoke<string>('view_bundled', { files: bundledFiles })
        entry('内置曲库 · JSON 副本', path, '展开时从程序更新副本。' + format, 'bundled')
      }
    } catch (e) {
      area.append(document.createTextNode('无法准备文件 · ' + String(e)))
    }
  }
}
function showLibrary(message = '') {
  modal(
    '曲库',
    `<label class="search">${icon(Search)}<input id="search" placeholder="搜索曲名或作曲家" /></label>
 <div class="packBar"><span>钢琴曲 · ${songs.length} 首</span>
 <button id="reloadPack" title="重新扫描曲库目录" aria-label="刷新曲库">${icon(RefreshCw, 16)}</button>
 <button id="getPack">${icon(ExternalLink, 15)}下载曲包</button>
 <button id="importPack">${icon(Download, 16)}导入曲包</button></div>
 <input id="packFile" type="file" accept=".zip,.json" hidden>
 ${storageSection()}
 <div id="packMessage" role="status"></div><div id="list"></div>`,
  )
  setupLocations(false)
  const notice = $('#packMessage')
  notice.textContent = [message, libraryNotice || startupError].filter(Boolean).join(' · ')
  const file = $input('packFile')
  $('#importPack').onclick = () => file.click()
  $('#getPack').onclick = () => {
    if (isTauri()) void invoke('open_releases').catch((e) => (notice.textContent = String(e)))
    else
      window.open(
        'https://github.com/primercoder/keyboard-piano-library/releases/latest',
        '_blank',
        'noopener',
      )
  }
  async function reload(pack?: File) {
    notice.textContent = '正在读取曲谱…'
    try {
      const before = songs.length
      const count = pack ? await importPack(pack) : await refreshLibrary()
      startupError = ''
      if (!song.created) {
        const current = songs.findIndex((s) => s.title === song.title)
        // Keep the playing snapshot and its clock even if a file changed on disk.
        if (playing) songIndex = current
        else if (!songs.includes(song)) choose(songs[current] ?? songs[0])
      }
      if (notice.isConnected && dialog.open)
        showLibrary(pack ? `已导入 ${count} 首 · 新增 ${songs.length - before} 首` : '已刷新曲库')
    } catch (e) {
      notice.textContent = '读取失败 · ' + String(e)
    } finally {
      file.value = ''
    }
  }
  file.onchange = () => {
    if (file.files?.length) void reload(file.files[0])
  }
  $('#reloadPack').onclick = () => void reload()
  function filter() {
    const q = $input('search').value.trim().toLowerCase()
    $('#list').innerHTML =
      songs
        .map((s, i) =>
          (s.title + s.author).toLowerCase().includes(q)
            ? `<div class="work"><button data-song="${i}" class="song ${song === s ? 'selected' : ''}"><span>${i === songIndex ? icon(AudioLines) : String(i + 1).padStart(2, '0')}</span><div>${escapeText(s.title)}<small>${escapeText(s.author)} · ${escapeText(s.kind)}</small></div><small>${clock(s.length / 1000)}</small></button>${exportButton(i)}</div>`
            : '',
        )
        .join('') || '<p>没有匹配的曲目</p>'
  }
  $('#search').oninput = filter
  filter()
  $('#list').onclick = (e) => {
    const target = e.target as HTMLElement
    const download = target.closest<HTMLElement>('[data-export]')
    if (download) {
      const q = $input('search').value,
        top = dialog.scrollTop
      showExport(songs[Number(download.dataset.export)], () => {
        showLibrary()
        $input('search').value = q
        $('#search').dispatchEvent(new Event('input'))
        dialog.scrollTop = top
      })
      return
    }
    const b = target.closest<HTMLElement>('[data-song]')
    if (b) {
      const selected = songs[Number(b.dataset.song)]
      if (selected !== song) choose(selected)
      dialog.close()
    }
  }
}
$('#library').onclick = () => showLibrary()
const textScore = () =>
  sequence(
    map,
    song.notes.map((e) => e.pitch),
  )
async function copyScore() {
  const text = textScore()
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const field = document.createElement('textarea')
    ;(dialog.open ? dialog : document.body).append(field)
    field.value = text
    field.select()
    const ok = document.execCommand('copy')
    field.remove()
    if (!ok) {
      if (!dialog.open) showScore()
      $('#sequence').focus()
      $<HTMLTextAreaElement>('#sequence').select()
      return
    }
  }
  if (dialog.open) $('#copyAll').innerHTML = icon(Check) + ' 已复制'
  else toast('已复制按键序列')
}
const pageSize = 120
function showScore(savedPage?: number, scroll = 0, outerScroll = 0) {
  // Keep the entire practice group together, even at page boundaries.
  const groupRight: number[] = []
  for (let i = 0; i < groups.length; i++) {
    const start = groups[i].start
    groupRight[start] = Math.max(groupRight[start] ?? 0, positions[i])
  }
  const boundaries = [0]
  while (boundaries[boundaries.length - 1] < groups.length) {
    const last = Math.min(boundaries[boundaries.length - 1] + pageSize, groups.length) - 1
    boundaries.push(groups[last].end)
  }
  const pages = boundaries.length - 1
  let page = savedPage ?? boundaries.findIndex((end) => end > index) - 1
  modal(
    song.title,
    `<div class="sheetHeader"><p>按键谱 · 点击音符跳转，悬停查看时间</p><div class="grow"></div>${pages > 1 ? '<button id="backPage">上一页</button><span id="pageNum"></span><button id="nextPage">下一页</button>' : ''}</div><div id="sheet"></div>
 <p>文本序列 · ${map.layout === 'hands' ? '⇦ LShift+ 按住左 Shift · ⇨ RShift+ 按住右 Shift' : '⇧ Shift+ 按住任一 Shift'}</p>
 <textarea readonly id="sequence">${textScore()}</textarea><footer><button id="sheetMapping">${icon(Keyboard, 17)}修改键位</button><button class="primary" id="copyAll">${icon(Copy, 16)}复制序列</button></footer>`,
    true,
  )
  function showPage() {
    const start = boundaries[page]
    const sheet = $('#sheet')
    const width = sheet.clientWidth - 76
    const lines: string[] = []
    let origin = positions[start],
      line = ''
    for (let i = start; i < boundaries[page + 1]; i++) {
      if (i === groups[i].start && groupRight[i] - origin + tileWidth > width && line) {
        lines.push(line)
        origin = positions[i]
        line = ''
      }
      line += tile(song.notes[i].pitch, i, positions[i] - origin)
    }
    lines.push(line)
    sheet.innerHTML = lines.map((row) => '<div class="staff">' + row + '</div>').join('')
    sheet.scrollTop = 0
    markSheet(targets())
    if (pages > 1) {
      $('#pageNum').textContent = page + 1 + ' / ' + pages
      $<HTMLButtonElement>('#backPage').disabled = page === 0
      $<HTMLButtonElement>('#nextPage').disabled = page === pages - 1
    }
  }
  if (pages > 1) {
    $('#backPage').onclick = () => {
      page--
      showPage()
    }
    $('#nextPage').onclick = () => {
      page++
      showPage()
    }
  }
  showPage()
  $('#sheet').scrollTop = scroll
  dialog.scrollTop = outerScroll
  $('#sheetMapping').onclick = () => {
    const offset = $('#sheet').scrollTop
    const outer = dialog.scrollTop
    const focus =
      index >= boundaries[page] && index < boundaries[page + 1] ? index : boundaries[page]
    openMapping(song.notes[focus].pitch, () => showScore(page, offset, outer))
  }
  $('#copyAll').onclick = copyScore
  $('#sheet').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')
    if (b) {
      seekTo(Number(b.dataset.i))
      dialog.close()
    }
  }
}
$('#copy').onclick = copyScore
$('#full').onclick = () => showScore()
$('#mapping').onclick = () => openMapping(60)
let previewTimer = 0
function openMapping(pitch: number, returnToSheet?: () => void) {
  function done() {
    editKey = undefined
    if (returnToSheet) returnToSheet()
    else dialog.close()
  }
  let draft = map
  modal(
    '键位设置',
    `<div class="zones"><button id="zone0"></button><button id="zone1"></button></div>
 <div id="pitches"></div>
 <h3 id="selected"></h3>
 <div id="layout"></div>
 <p id="hint"></p>
 <footer>${btn('reset', '恢复默认', RotateCcw, '恢复默认')}<div class="grow"></div><button id="cancel">取消</button><button class="primary" id="apply">保存设置</button></footer>`,
    true,
  )
  function draw() {
    const hands = draft.layout === 'hands'
    const shifted = secondary(draft, pitch)
    $('#zone0').textContent = hands ? '直接演奏 · F♯2 – E6' : '经典低音 · A0 – E4'
    $('#zone1').textContent = hands ? 'Shift 扩展 · A0 – F2 / F6 – C8' : '经典高音 · F4 – C8'
    for (const i of [0, 1]) $('#zone' + i).classList.toggle('selected', i === Number(shifted))
    $('#pitches').innerHTML = pitches
      .filter((n) => secondary(draft, n) === shifted)
      .map((n) => {
        const b = binding(draft, n)
        return `<button data-pitch="${n}" title="${keyLabel(b)}" class="${hands && n === 89 ? 'upper-range' : ''} ${pitch === n ? 'selected' : ''}">${noteName(n)}<small>${b.shift ? shiftSymbol[b.shift] : ''}${pad(b.key)}</small></button>`
      })
      .join('')
    $('#selected').textContent =
      `${noteName(pitch)} · ${keyLabel(binding(draft, pitch))}　点击下方键位或按实体键修改`
    $('#layout').innerHTML = rows
      .map(
        (row) =>
          '<div>' +
          [...row]
            .map((k) => {
              const n = assigned(draft, k, shifted)
              const side = hands ? hand(k) : ''
              const hint = hands && shifted ? shiftName[hand(k)] + ' + ' : ''
              return `<button title="${hint}${pad(k)} · ${n === undefined ? '未分配' : noteName(n)}" class="${side} ${n === pitch ? 'selected' : ''}" data-k="${keys.indexOf(k)}">${pad(k)}<small>${n === undefined ? '—' : noteName(n)}</small></button>`
            })
            .join('') +
          '</div>',
      )
      .join('')
    $('#hint').textContent = hands
      ? '左右手以空隙分开。⇦ 按左 Shift，⇨ 按右 Shift。改键只交换同一层的音。'
      : '已保留经典自定义布局。按任一 Shift 切换高音，恢复默认可改用左右手布局。'
  }
  editKey = (k) => {
    const old = assigned(draft, k, secondary(draft, pitch))
    draft = rebind(draft, pitch, k)
    draw()
    $('#hint').textContent =
      old !== undefined && old !== pitch
        ? `已交换 ${noteName(old)} 和 ${noteName(pitch)} 的键位，保存后生效。`
        : `已为 ${noteName(pitch)} 设置 ${keyLabel(binding(draft, pitch))}，保存后生效。`
  }
  $('#layout').onclick = (e) => {
    const i = (e.target as HTMLElement).closest<HTMLElement>('[data-k]')?.dataset.k
    if (i !== undefined) editKey?.(keys[Number(i)])
  }
  $('#pitches').onclick = (e) => {
    const n = (e.target as HTMLElement).closest<HTMLElement>('[data-pitch]')?.dataset.pitch
    if (n) {
      pitch = Number(n)
      draw()
      piano.play('preview', pitch)
      clearTimeout(previewTimer)
      previewTimer = window.setTimeout(() => piano.stop('preview', true), 450)
    }
  }
  $('#zone0').onclick = () => {
    pitch = 60
    draw()
  }
  $('#zone1').onclick = () => {
    pitch = draft.layout === 'hands' ? 21 : 65
    draw()
  }
  $('#reset').onclick = () => {
    draft = defaults()
    draw()
    $('#hint').textContent = '已恢复默认布局，保存后生效。'
  }
  $('#apply').onclick = () => {
    map = draft
    save('mapping', map)
    renderKeys()
    renderScore()
    done()
    if (!returnToSheet) toast('键位和按键谱已更新')
  }
  $('#cancel').onclick = done
  draw()
}
const tempo = $input('tempo')
let bpm = Number(read('bpm')) || 96,
  timer = 0,
  clickTime = 0
function setTempo(n: number) {
  const previousBpm = bpm
  bpm = Math.min(220, Math.max(40, Math.round(n) || 96))
  tempo.value = String(bpm)
  save('bpm', bpm)
  // Keep the beat phase when an arrow key repeats.
  if (timer && clickTime > piano.now)
    clickTime = piano.now + ((clickTime - piano.now) * previousBpm) / bpm
}
setTempo(bpm)
tempo.onchange = () => setTempo(+tempo.value)
tempo.onkeydown = (e) => {
  if (e.key === 'Enter') tempo.blur()
}
$('#slower').onclick = () => setTempo(bpm - 1)
$('#faster').onclick = () => setTempo(bpm + 1)
function stopMet() {
  clearInterval(timer)
  timer = 0
  $('#met').setAttribute('aria-pressed', 'false')
  $('#metHint').classList.remove('engaged')
}
function toggleMet() {
  if (timer) {
    stopMet()
    return
  }
  piano.unlock()
  clickTime = piano.now
  $('#met').setAttribute('aria-pressed', 'true')
  $('#metHint').classList.add('engaged')
  timer = window.setInterval(() => {
    if (clickTime < piano.now - 0.2) clickTime = piano.now
    if (clickTime < piano.now + 0.085) {
      piano.tick(Math.max(clickTime, piano.now))
      clickTime += 60 / bpm
    }
  }, 25)
}
$('#met').setAttribute('aria-pressed', 'false')
$('#met').setAttribute('aria-keyshortcuts', 'Space')
$('#met').title = '空格 · 启停节拍器'
$('#slower').title = '← 或 ↓ · 减慢 1 BPM'
$('#faster').title = '→ 或 ↑ · 加快 1 BPM'

function loadWorks(): Piece[] {
  try {
    const list = JSON.parse(read('works') ?? '[]')
    if (!Array.isArray(list)) return []
    // Older versions also wrote the physical shortcut. Pitch already identifies the note.
    let migrated = false
    const items = list.filter(
      (w) =>
        w?.created &&
        typeof w.title === 'string' &&
        Array.isArray(w.notes) &&
        w.notes.length &&
        w.notes.every((n: { pitch: number }) => pitches.includes(n?.pitch)),
    )
    for (const piece of items)
      for (const note of piece.notes) {
        if ('key' in note || 'shift' in note) {
          delete note.key
          delete note.shift
          migrated = true
        }
      }
    if (migrated) {
      try {
        save('works', list)
      } catch {
        toast('本次已忽略旧键位，存储空间不足，未能写入更新')
      }
    }
    return items
  } catch {}
  return []
}
let works = loadWorks()
let pendingMirror = Promise.resolve('')
function mirrorWorks() {
  const data = JSON.stringify(works)
  const write = () => invoke<string>('mirror_works', { data })
  pendingMirror = pendingMirror.then(write, write)
  return pendingMirror
}
function syncWorks() {
  if (isTauri()) void mirrorWorks().catch(() => toast('作品已保存在本机，但未能同步 JSON 副本'))
}
if (works.length) syncWorks()
function persist(items: Piece[]) {
  works = items
  try {
    save('works', items)
    syncWorks()
    return true
  } catch {
    toast('本地存储空间不足，本次更改仅在当前窗口生效')
    return false
  }
}
function setRecording(on: boolean) {
  for (const id of [
    'play',
    'next',
    'prev',
    'library',
    'works',
    'mapping',
    'follow',
    'copy',
    'full',
    'seek',
    'scrollScore',
    'speed',
    'loop',
  ]) {
    $input(id).disabled = on
  }
  document.body.classList.toggle('recording', on)
  toggle('record', on)
  $('#recordTitle').textContent = on ? '结束创作' : '创作模式'
}
function startTake() {
  pause()
  clearHands(false)
  setFollow(false)
  take = new Take(pedalSources.size > 0)
  setRecording(true)
  $('h1').textContent = '自由创作'
  $('.title span').textContent = '记录中'
  $('#author').textContent = '弹下第一个音开始计时，按 Esc 保存'
  strip.live()
  $('#count').textContent = '0 个音'
  const refresh = () => {
    if (take) $('#recordTime').textContent = clock(take.elapsed(performance.now()) / 1000)
  }
  refresh()
  ticker = window.setInterval(refresh, 150)
}
function finishTake() {
  if (!take) return
  const piece = take.finish(performance.now())
  take = undefined
  clearInterval(ticker)
  setRecording(false)
  clearHands(false)
  if (piece) {
    const stored = persist([piece, ...works])
    choose(piece)
    if (stored) toast('已保存到「创作」')
  } else {
    renderScore()
    toast('没有弹奏，未生成记录')
  }
}
$('#record').onclick = () => (take ? finishTake() : startTake())
window.addEventListener('pagehide', finishTake)
function escapeText(text: string) {
  const node = document.createElement('span')
  node.textContent = text
  return node.innerHTML
}
function showWorks() {
  modal(
    '创作',
    `<p>保存在这台设备上 · 点击作品即可回放</p>${storageSection()}<div id="myList"></div>`,
  )
  setupLocations(true)
  const list = $('#myList')
  if (!works.length) {
    list.innerHTML =
      '<p class="empty">还没有作品。开启创作模式，弹奏后按 Esc 保存。</p><footer><button id="begin" class="primary">开始创作</button></footer>'
    $('#begin').onclick = () => {
      dialog.close()
      startTake()
    }
  }
  works.forEach((w) => {
    const row = document.createElement('div')
    row.className = 'work'
    row.innerHTML = `<button class="song ${song === w ? 'selected' : ''}"><span>${icon(Play, 17)}</span><div>${escapeText(w.title)}<small>${new Date(w.created!).toLocaleString()} · ${w.notes.length} 个音 · ${clock(w.length / 1000)}</small></div></button>
   ${exportButton()}<button title="重命名" aria-label="重命名">${icon(Pencil, 16)}</button><button title="删除" aria-label="删除">${icon(Trash2, 16)}</button>`
    list.append(row)
    const [open, download, rename, remove] = row.querySelectorAll('button')
    download.onclick = () => showExport(w, showWorks)
    open.onclick = () => {
      dialog.close()
      if (w !== song) choose(w)
      if (!playing) play()
    }
    rename.onclick = () => {
      row.innerHTML =
        '<input aria-label="作品名称" maxlength="50"><button>取消</button><button class="primary">保存</button>'
      const field = row.querySelector('input')!
      field.value = w.title
      field.select()
      const [cancel, apply] = row.querySelectorAll('button')
      cancel.onclick = showWorks
      apply.onclick = () => {
        if (!field.value.trim()) {
          field.focus()
          return
        }
        w.title = field.value.trim()
        persist(works)
        if (song === w) renderScore()
        showWorks()
      }
      field.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) apply.click()
      }
    }
    remove.onclick = () => {
      row.innerHTML =
        '<div class="grow">确定删除这首作品？</div><button>取消</button><button class="primary danger">确认删除</button>'
      const [cancel, apply] = row.querySelectorAll('button')
      cancel.onclick = showWorks
      apply.onclick = () => {
        persist(works.filter((item) => item !== w))
        if (song === w) choose(songs[0])
        showWorks()
      }
    }
  })
}
$('#works').onclick = showWorks
$('#help').onclick = () => {
  modal(
    '演奏指南',
    `<button id="replayGuide" class="primary" ${take ? 'disabled' : ''}>${icon(Lightbulb, 17)}重新观看引导</button>
<h3>${icon(Keyboard)} 键盘演奏</h3>
<p>按美式键盘上的对应位置演奏，字母无需区分大小写。空格专用于节拍器。${map.layout === 'hands' ? '⇦ 代表左 Shift，⇨ 代表右 Shift。' : '⇧ 代表任一 Shift。'}没有箭头的琴键直接按即可。也可以用鼠标或触屏滑奏。</p>
<p>${map.layout === 'hands' ? '默认布局从左到右升高，G 是中央 C。左 Shift 只降低左手，右 Shift 只升高右手，可以同时按住。没有复用的键保持原音。' : '正在使用经典布局，任一 Shift 都可以切换高音。恢复默认可启用左右手布局。'}按住任一侧 Ctrl，松开的音会继续响，放开踏板后自然衰减。Ctrl 和 Shift 可以同时按住。</p>
<p>开启「音名提示」可在琴键顶部查看音名和八度，例如中央 C 是 C4。♯ 代表升半音。「键位标注」可单独开关。</p>
<h3>${icon(Lightbulb)} 练习曲目</h3>
<p>按键谱从左往右读，上排是中央 C 及以上的音，下排是更低的音。开启跟弹后，和弦和相隔不超过 80 毫秒的双手音会一起亮起，顺序不限，弹齐再前进。弹完自动回到第一音，关闭跟弹开关即可结束。点击按键谱可以跳转，展开后可查看和复制全曲按键。播放速度与节拍器可独立调整。</p>
<h3>${icon(NotebookPen)} 创作与快捷键</h3>
<p>打开创作模式，从第一音开始记录，Esc 或关闭开关自动保存。按空格启停节拍器，↑ 或 → 加快，↓ 或 ← 减慢，每次 1 BPM，长按可连续调整。拖动谱下滑条浏览，播放时松开 3 秒后恢复跟随，暂停时保留浏览位置，滑动不改变播放进度。</p>
<h3>${icon(SlidersHorizontal)} 声音</h3>
<p>三种音色基于同一套 Yamaha C5 录音调音。采样来自 Alexander Holm 的 Salamander Grand Piano V2，由 Tone.js 分发，采用 CC BY 3.0 许可。若听到合成音，请检查系统的 MP3 解码支持。</p>
<p>《月光奏鸣曲》三个乐章的按键时间表由 Stewart Holmes 编订的 Mutopia #276 转换并调整速度与力度，按 CC BY-SA 2.5 共享。https://creativecommons.org/licenses/by-sa/2.5/</p>`,
  )

  $('#replayGuide').onclick = () => {
    dialog.close()
    showGuide()
  }
}
function showGuide() {
  const key = pad(binding(map, 60).key)
  startGuide(
    key,
    map.layout === 'hands',
    () => {
      piano.play('guide', 60)
      pianoKey(60).classList.add('down')
    },
    () => {
      piano.stop('guide', true)
      highlight()
    },
    () => {
      try {
        save('guideSeen', true)
      } catch {
        toast('存储空间不足，未能保存教学进度')
      }
      $('#help').focus({ preventScroll: true })
    },
  )
}
if (read('guideSeen') !== 'true') showGuide()
