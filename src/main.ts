import {
  createElement,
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
  split,
  keys,
  rows,
  resolve,
  valid,
  rebind,
  defaults,
  noteName,
  isBlack,
  isHigh,
  sequence,
} from './mapping'
import { landscape } from './scene'
import { songs } from './songs'
import { Piano } from './sound'
import './style.css'
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const icon = (name: IconNode, size = 19) =>
  createElement(name, { width: size, height: size, 'stroke-width': 1.85, 'aria-hidden': 'true' })
    .outerHTML
const arrow = icon(ArrowBigUp, 15)
const pad = (k: string) => (k === ' ' ? '␣' : k.toUpperCase())
const btn = (id: string, label: string, svg: IconNode, extra = '') =>
  `<button id="${id}" title="${label}" aria-label="${label}">${icon(svg)}${extra}</button>`
const switcher = (id: string, label: string, svg?: IconNode) =>
  `<button role="switch" aria-checked="false" id="${id}">${svg ? icon(svg) : ''}${label}<i></i></button>`
const read = (k: string) => localStorage.getItem('pianora.' + k)
const save = (k: string, v: unknown) => localStorage.setItem('pianora.' + k, JSON.stringify(v))
function initial() {
  try {
    const m = JSON.parse(read('mapping') ?? 'null')
    if (valid(m)) return m
  } catch {}
  return defaults()
}
let map = initial()
const piano = new Piano()
let songIndex = Number(read('song')) || 0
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
${btn('library', '曲库', ListMusic, '曲库')}${btn('mapping', '键位设置', Keyboard, '键位设置')}
<span class="rule"></span>
<div class="volume">${btn('mute', '静音', Volume2)}<input aria-label="音量" type="range" id="volume" min="0" max="100" value="78"></div>
${btn('help', '使用帮助', CircleHelp)}
</nav></header>
<main>
<section class="music">
<div class="hero">
<canvas aria-hidden="true"></canvas>
<div class="details">
<div class="title"><h1></h1><span>简易版</span></div>
<div id="author"></div>
<div class="player">
${btn('prev', '上一首', SkipBack)}${btn('play', '播放示范', Play)}${btn('next', '下一首', SkipForward)}
<span class="rule"></span>
<label class="select"><select aria-label="播放速度" id="speed">${[0.5, 0.75, 1, 1.25, 1.5, 2].map((n) => `<option value="${n}" ${n === 1 ? 'selected' : ''}>${Number.isInteger(n) ? n.toFixed(1) : n}×</option>`).join('')}</select>${icon(ChevronDown, 15)}</label>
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
<div class="strip"><div id="track"></div></div>
</div>
</section>
<section class="instrument">
<div class="tools sound">
${icon(PianoIcon, 21)}<label class="select"><select aria-label="钢琴音色" id="preset"><option>三角钢琴</option><option>柔和钢琴</option><option>明亮钢琴</option></select>${icon(ChevronDown, 16)}</label>
<span class="rule"></span>
${switcher('sustain', '延音', AudioLines)}
${btn('met', '节拍器', Metronome, '节拍器')}
<div class="grow"></div>
<div id="played"></div>
${switcher('labels', '键位标注')}
</div>
<div class="case"><div id="bed"></div></div>
<div class="legend">
<span id="low"><b></b>低音区 A0–E4</span><span id="high"><b></b>高音区 F4–C8</span>
<span class="rule"></span>
<span>${arrow} 需按住 <kbd>Shift</kbd></span><span><strong>␣</strong> 空格键</span>
<div class="grow"></div><span>${icon(MousePointerClick, 16)} 点击演奏 · 右键修改键位</span>
</div>
</section>
</main>
<dialog></dialog><div id="toast" role="status"></div>`
landscape($('canvas'))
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
const preset = $<HTMLSelectElement>('#preset')
preset.selectedIndex = Number(read('tone')) || 0
piano.preset(preset.selectedIndex)
preset.onchange = () => {
  piano.preset(preset.selectedIndex)
  save('tone', preset.selectedIndex)
  preset.blur()
}
let sustain = read('sustain') === 'true',
  labels = read('labels') !== 'false'
function switches() {
  toggle('sustain', sustain)
  piano.sustain = sustain
  toggle('labels', labels)
  $('#bed').classList.toggle('plain', !labels)
}
switches()
$('#sustain').onclick = () => {
  sustain = !sustain
  save('sustain', sustain)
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
  $('#bed').innerHTML = pitches
    .map((n) => {
      const black = isBlack(n),
        pos = black ? w - 0.315 : w++
      const b = binding(map, n)
      const label = (b.shift ? 'Shift + ' : '') + pad(b.key)
      return `<button tabindex="-1" id="n${n}" data-note="${n}" title="${noteName(n)} · ${label}" aria-label="${noteName(n)} ${label}" class="key ${black ? 'black' : 'white'} ${isHigh(n) ? 'treble' : 'bass'}" style="left:${(pos / 52) * 100}%">
   <span>${b.shift ? arrow : ''}${pad(b.key)}</span>${n % 12 === 0 ? `<small>${noteName(n)}</small>` : ''}</button>`
    })
    .join('')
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
  highlight()
  if (follow && !playing) {
    if (n === song.notes[index].pitch) {
      if (index === song.notes.length - 1) {
        if (!loop) {
          toast('练习完成')
          setFollow(false)
        }
        seekTo(0)
      } else seekTo(index + 1)
    } else {
      const current = $('.current')
      current.classList.remove('miss')
      void current.offsetHeight
      current.classList.add('miss')
    }
  }
}
function release(id: string) {
  if (!held.delete(id)) return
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
  if (n) openMapping(n)
}
const shifts = new Set<string>()
function shiftState(on: boolean) {
  $('#high').classList.toggle('shift', on)
  bed.classList.toggle('shift', on)
}
let editKey: ((key: string) => void) | undefined
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const k = fromCode(e.code)
  if (dialog.open) {
    if (editKey && k) {
      e.preventDefault()
      if (!e.repeat) editKey(k)
    }
    return
  }
  if (e.code.startsWith('Shift')) {
    shifts.add(e.code)
    shiftState(true)
  }
  if (!k) return
  e.preventDefault()
  const pitch = resolve(map, k, e.shiftKey)
  if (!e.repeat && pitch !== undefined) press(e.code, pitch)
})
window.addEventListener('keyup', (e) => {
  if (e.code.startsWith('Shift')) {
    shifts.delete(e.code)
    shiftState(shifts.size > 0)
  }
  release(e.code)
})
function clearHands() {
  held.clear()
  shifts.clear()
  highlight()
  shiftState(false)
  piano.silence()
}
window.addEventListener('blur', () => {
  pause()
  clearHands()
  stopMet()
})

const track = $('#track'),
  seek = $input('seek')
const duration = () => 60 / song.bpm / rate
let beat = 0,
  start = 0,
  frame = 0,
  next = 0
function tile(n: number, i: number) {
  const b = binding(map, n)
  return `<button class="tile" data-i="${i}" title="跳至第 ${i + 1} 音"><b>${b.shift ? arrow : ''}${pad(b.key)}</b><small>${noteName(n)}</small></button>`
}
function renderScore() {
  $('h1').textContent = song.title
  $('#author').textContent = song.author
  track.innerHTML = song.notes.map(({ pitch }, i) => tile(pitch, i)).join('')
  seek.max = String(song.beats)
  $('#total').textContent = clock(song.beats * duration())
  update()
}
function update() {
  seek.value = String(beat)
  progress(seek)
  $('#elapsed').textContent = clock(beat * duration())
  $('#count').textContent = `${index + 1} / ${song.notes.length}`
  const current = track.children[index] as HTMLElement
  track.querySelector('.current')?.classList.remove('current')
  current.classList.add('current')
  track.scrollLeft = Math.max(0, current.offsetLeft - track.clientWidth * 0.22)
  document.querySelector('.target')?.classList.remove('target')
  if (follow) pianoKey(song.notes[index].pitch).classList.add('target')
}
window.addEventListener('resize', update)
const atBeat = (b: number) => song.notes.findLastIndex((v) => v.beat <= b)
function seekTo(i: number) {
  const resume = playing
  pause()
  index = i
  beat = song.notes[i].beat
  update()
  if (resume) play()
}
track.onclick = (e) => {
  const j = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i
  if (j !== undefined) seekTo(Number(j))
}
seek.oninput = () => seekTo(Math.max(0, atBeat(Number(seek.value))))
function setFollow(on: boolean) {
  if (on) pause()
  follow = on
  toggle('follow', follow)
  update()
}
$('#follow').onclick = () => {
  setFollow(!follow)
  if (follow) toast('跟随亮起的琴键，弹对后自动前进')
}
function setSong(i: number) {
  pause()
  songIndex = (i + songs.length) % songs.length
  song = songs[songIndex]
  save('song', songIndex)
  index = beat = 0
  renderScore()
}
$('#prev').onclick = () => setSong(songIndex - 1)
$('#next').onclick = () => setSong(songIndex + 1)
$('#speed').onchange = () => {
  const resume = playing
  pause()
  rate = Number($input('speed').value)
  $('#speed').blur()
  $('#total').textContent = clock(song.beats * duration())
  update()
  if (resume) play()
}
$('#loop').onclick = () => {
  loop = !loop
  $('#loop').setAttribute('aria-pressed', String(loop))
}
const demo = new Map<string, number>()
function pause() {
  if (!playing) return
  beat = song.notes[index].beat
  playing = false
  cancelAnimationFrame(frame)
  demo.forEach((_, id) => piano.stop(id, true))
  demo.clear()
  if (held.delete('demo')) highlight()
  $('#play').innerHTML = icon(Play, 23)
  $('#play').setAttribute('aria-label', ($('#play').title = '播放示范'))
}
function play() {
  if (follow) setFollow(false)
  piano.unlock()
  playing = true
  $('#play').innerHTML = icon(Pause, 22)
  $('#play').setAttribute('aria-label', ($('#play').title = '暂停'))
  next = index
  start = piano.now - beat * duration()
  run()
}
function run() {
  beat = Math.max(0, (piano.now - start) / duration())
  if (beat >= song.beats) {
    pause()
    seekTo(0)
    if (loop) play()
    return
  }
  while (next < song.notes.length && song.notes[next].beat <= beat + 0.1 / duration()) {
    const event = song.notes[next],
      end = event.beat + event.duration
    if (end > beat) {
      const id = 'demo' + next
      piano.play(id, event.pitch, Math.max(piano.now, start + event.beat * duration()))
      demo.set(id, end - 0.12)
    }
    next++
  }
  demo.forEach((end, id) => {
    if (end <= beat) {
      piano.stop(id, false, true)
      demo.delete(id)
    }
  })
  const i = atBeat(beat)
  const n = demo.has('demo' + i) ? song.notes[i].pitch : undefined
  if (n !== held.get('demo')) {
    if (n) held.set('demo', n)
    else held.delete('demo')
    highlight()
  }
  if (i !== index) {
    index = i
    update()
  }
  seek.value = String(beat)
  progress(seek)
  $('#elapsed').textContent = clock(beat * duration())
  frame = requestAnimationFrame(run)
}
$('#play').onclick = () => (playing ? pause() : play())
renderKeys()
renderScore()
piano.load().then((count) => {
  document.body.dataset.samples = String(30 - count)
  if (count) toast('部分采样不可用，已启用合成音补足')
})

function modal(title: string, content: string, wide = false) {
  pause()
  clearHands()
  dialog.className = wide ? 'wide' : ''
  dialog.innerHTML = `<div class="modalTitle"><h2>${title}</h2>${btn('close', '关闭', X)}</div><div class="content">${content}</div>`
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
$('#library').onclick = () => {
  modal(
    '曲库',
    `<label class="search">${icon(Search)}<input id="search" placeholder="搜索曲名或作曲家" /></label>
 <p>经典旋律 · 简易版</p><div id="list"></div>`,
  )
  function filter() {
    const q = $input('search').value.trim().toLowerCase()
    $('#list').innerHTML =
      songs
        .map((s, i) =>
          (s.title + s.author).toLowerCase().includes(q)
            ? `<button data-song="${i}" class="song ${song === s ? 'selected' : ''}"><span>${i === songIndex ? icon(AudioLines) : String(i + 1).padStart(2, '0')}</span><div>${s.title}<small>${s.author}</small></div><small>${clock((s.beats * 60) / s.bpm)}</small></button>`
            : '',
        )
        .join('') || '<p>没有匹配的曲目</p>'
  }
  $('#search').oninput = filter
  filter()
  $('#list').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-song]')
    if (b) {
      setSong(Number(b.dataset.song))
      dialog.close()
    }
  }
}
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
function showScore() {
  modal(
    song.title,
    `<p>按键谱 · 点击任意音符跳转练习</p><div id="sheet">${track.innerHTML}</div>
 <p>文本序列 · Shift+ 表示组合键，Space 表示空格</p>
 <textarea readonly id="sequence">${textScore()}</textarea><footer><button class="primary" id="copyAll">${icon(Copy, 16)}复制序列</button></footer>`,
    true,
  )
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
$('#full').onclick = showScore
$('#mapping').onclick = () => openMapping(60)
let previewTimer = 0
function openMapping(pitch: number) {
  let draft = map.slice()
  modal(
    '键位设置',
    `<div class="zones"><button id="zone0">低音区 · A0 – E4</button><button id="zone1">高音区 · F4 – C8</button></div>
 <div id="pitches"></div>
 <h3 id="selected"></h3>
 <div id="layout"></div>
 <p id="hint"></p>
 <footer>${btn('reset', '恢复默认', RotateCcw, '恢复默认')}<div class="grow"></div><button id="cancel">取消</button><button class="primary" id="apply">保存设置</button></footer>`,
    true,
  )
  function draw() {
    for (const i of [0, 1]) $('#zone' + i).classList.toggle('selected', i === Number(isHigh(pitch)))
    $('#pitches').innerHTML = pitches
      .filter((n) => isHigh(n) === isHigh(pitch))
      .map(
        (n) => `
  <button data-pitch="${n}" class="${pitch === n ? 'selected' : ''}">${noteName(n)}<small>${binding(draft, n).shift ? '⇧' : ''}${pad(draft[n - 21])}</small></button>`,
      )
      .join('')
    $('#selected').textContent = `为 ${noteName(pitch)} 选择按键，或直接按下实体键`
    $('#layout').innerHTML = rows
      .map(
        (row) =>
          `<div>${[...row].map((k) => `<button class="${k === draft[pitch - 21] ? 'selected' : ''}" data-k="${keys.indexOf(k)}">${k === ' ' ? '空格' : pad(k)}</button>`).join('')}</div>`,
      )
      .join('')
    $('#hint').textContent = '同区内重复分配会交换键位。跨区重用时，高音需按住 Shift。'
  }
  editKey = (k) => {
    const old = resolve(draft, k, isHigh(pitch))
    const swap =
      old !== undefined && old !== pitch && isHigh(pitch) === isHigh(old) && draft[old - 21] === k
    draft = rebind(draft, pitch, k)
    draw()
    $('#hint').textContent = swap
      ? `已交换 ${noteName(old)} 和 ${noteName(pitch)} 的键位，保存后生效。`
      : `已为 ${noteName(pitch)} 设置 ${pad(k)}，保存后生效。`
  }
  $('#layout').onclick = (e) => {
    const i = (e.target as HTMLElement).dataset.k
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
    pitch = split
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
    dialog.close()
    toast('键位和按键谱已更新')
  }
  $('#cancel').onclick = () => dialog.close()
  draw()
}
let bpm = 96,
  timer = 0,
  clickTime = 0
function stopMet() {
  clearInterval(timer)
  timer = 0
  $('#met').setAttribute('aria-pressed', 'false')
}
$('#met').onclick = () => {
  if (timer) {
    stopMet()
    return
  }
  modal(
    '节拍器',
    `<h3 id="bpm">${bpm} BPM</h3><input id="tempo" aria-label="节拍速度" type="range" min="40" max="220" value="${bpm}"><footer><button class="primary" id="startMet">开启节拍器</button></footer>`,
  )
  const tempo = $input('tempo')
  progress(tempo)
  tempo.oninput = () => {
    bpm = Number(tempo.value)
    $('#bpm').textContent = bpm + ' BPM'
    progress(tempo)
  }
  $('#startMet').onclick = () => {
    dialog.close()
    piano.unlock()
    clickTime = piano.now
    $('#met').setAttribute('aria-pressed', 'true')
    timer = window.setInterval(() => {
      if (clickTime < piano.now - 0.2) clickTime = piano.now
      if (clickTime < piano.now + 0.1) {
        piano.tick(Math.max(clickTime, piano.now))
        clickTime += 60 / bpm
      }
    }, 25)
  }
}
$('#help').onclick = () =>
  modal(
    '演奏指南',
    `<h3>${icon(Keyboard)} 键盘演奏</h3>
<p>按美式键盘上的对应位置演奏，字母无需区分大小写。␣ 表示空格。标有 ⇧ 的琴键需要按住 Shift，其他键直接按即可。也可以用鼠标或触屏滑奏。</p>
<p>低音区 A0–E4，高音区 F4–C8。仅在跨区复用时才区分 Shift。开启延音后，松开琴键仍会自然延续。</p>
<h3>${icon(Lightbulb)} 练习曲目</h3>
<p>点击播放听示范，或打开跟弹模式，根据亮起的琴键逐音练习。点击按键谱可以跳转，展开后可查看和复制全曲按键。播放速度与节拍器可独立调整。</p>
<h3>${icon(SlidersHorizontal)} 声音</h3>
<p>三种音色基于同一套 Yamaha C5 录音调音。采样来自 Alexander Holm 的 Salamander Grand Piano V2，由 Tone.js 分发，采用 CC BY 3.0 许可。若听到合成音，请检查系统的 MP3 解码支持。</p>`,
  )
