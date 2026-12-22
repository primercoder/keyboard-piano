import { fromCode } from './mapping'
import './guide.css'

// Non-modal so the shortcut works while the reminder is visible, even during a take.
export function shortcutHints(pedal: HTMLElement, metronome: HTMLElement) {
  const hint = document.createElement('div')
  hint.id = 'shortcutHint'
  hint.setAttribute('role', 'status')
  hint.hidden = true
  document.body.append(hint)
  let timer = 0
  function hide() {
    hint.hidden = true
    clearTimeout(timer)
  }
  function show(target: HTMLElement, content: string) {
    hint.innerHTML = content
    hint.hidden = false
    const rect = target.getBoundingClientRect()
    hint.style.top = rect.top - hint.offsetHeight - 10 + 'px'
    hint.style.left = rect.left + rect.width / 2 - hint.offsetWidth / 2 + 'px'
    clearTimeout(timer)
    timer = window.setTimeout(hide, 4200)
  }
  pedal.onclick = () => show(pedal, '按住 <kbd>Ctrl</kbd> 延音，松开即释放')
  metronome.onclick = () => show(metronome, '按 <kbd>空格</kbd> 启停节拍器，方向键调速')
  window.addEventListener('pointerdown', hide)
  window.addEventListener('keydown', hide)
  window.addEventListener('blur', hide)
  window.addEventListener('resize', hide)
}

export function startGuide(
  centralKey: string,
  hands: boolean,
  play: () => void,
  release: () => void,
  finish: () => void,
) {
  const steps = [
    [
      '.case',
      '欢迎使用 Pianora',
      `先按一下 <kbd>${centralKey}</kbd>，听听中央 C（C4）。${hands ? '⇦ 按左 Shift 降低左手，⇨ 按右 Shift 升高右手。两手可以独立切换。' : '带 ⇧ 的音需要同时按住 <kbd>Shift</kbd>。'}`,
    ],
    [
      '#mapping',
      '设置顺手的键位',
      '右键点击琴键，或打开「键位设置」重新分配。保存后，按键谱会立即更新，曲子的音高不变。',
    ],
    [
      '#library',
      '挑一首喜欢的曲子',
      '在曲库搜索曲名或作曲家，点击曲目载入。想要更多曲子，可以下载曲包并直接导入 ZIP。',
    ],
    ['.player', '先听一遍', '点击播放听示范，用倍速菜单放慢难点。打开循环，就能反复练习整首曲子。'],
    [
      '.score',
      '看谱跟弹',
      '上排高音，下排低音，从左向右读谱。开启「跟弹模式」，弹齐亮起的琴键再前进，弹完从头再练。滑动按键谱只预览，点击音符可跳转。右上角可展开全谱。',
    ],
    [
      '#sustain, .metro',
      '控制延音和节拍',
      '按住 <kbd>Ctrl</kbd> 延音，松开释放。按 <kbd>空格</kbd> 启停节拍器，用方向键调速。点击这两个图标可以查看快捷键。',
    ],
    [
      '#record',
      '记录你的演奏',
      '打开创作模式，从第一个音开始计时。按 <kbd>Esc</kbd> 或关闭开关保存，延音和停顿都会保留。',
    ],
    [
      '#works',
      '回放与导出',
      '在「创作」里点击作品即可回放。曲库和创作列表右侧的导出按钮可保存 WAV。以后可点右上角的问号重看引导。',
    ],
  ]
  const guide = document.createElement('dialog')
  guide.id = 'guide'
  guide.setAttribute('aria-labelledby', 'guideTitle')
  guide.setAttribute('aria-describedby', 'guideText')
  guide.innerHTML = `<div id="guideSpot"></div>
  <section id="guideCard">
    <div class="guideBar"><strong>新手引导</strong><span id="guideCount"></span><button id="skipGuide" title="Esc">跳过</button></div>
    <div aria-live="polite"><h2 id="guideTitle"></h2><p id="guideText"></p></div>
    <footer><div id="guideProgress" aria-hidden="true"></div><button id="guidePrev">上一步</button><button id="guideNext" class="primary" autofocus></button></footer>
  </section>`
  document.body.append(guide)
  const get = (id: string) => guide.querySelector<HTMLElement>('#' + id)!
  const card = get('guideCard'),
    spot = get('guideSpot'),
    next = get('guideNext')
  let step = 0
  function place() {
    const rects = Array.from(document.querySelectorAll(steps[step][0]), (node) =>
      node.getBoundingClientRect(),
    )
    const top = Math.min(...rects.map((r) => r.top)) - 6,
      bottom = Math.max(...rects.map((r) => r.bottom)) + 6
    const left = Math.min(...rects.map((r) => r.left)) - 6,
      right = Math.max(...rects.map((r) => r.right)) + 6
    Object.assign(spot.style, {
      top: top + 'px',
      left: left + 'px',
      width: right - left + 'px',
      height: bottom - top + 'px',
    })
    const x = Math.max(
      14,
      Math.min(innerWidth - card.offsetWidth - 14, (left + right - card.offsetWidth) / 2),
    )
    const y =
      bottom + card.offsetHeight + 30 <= innerHeight ? bottom + 16 : top - card.offsetHeight - 16
    card.style.left = x + 'px'
    card.style.top = Math.max(12, y) + 'px'
  }
  function show(index: number) {
    release()
    step = index
    const [, title, description] = steps[step]
    get('guideTitle').textContent = title
    get('guideText').innerHTML = description
    get('guideCount').textContent = `${step + 1} / ${steps.length}`
    get('guideProgress').innerHTML = steps
      .map((_, i) => (i === step ? '<i class="active"></i>' : '<i></i>'))
      .join('')
    get('guidePrev').hidden = !step
    next.textContent = step === steps.length - 1 ? '开始演奏' : '下一步'
    place()
    next.focus({ preventScroll: true })
  }
  function end() {
    release()
    window.removeEventListener('resize', place)
    guide.close()
    guide.remove()
    finish()
  }
  get('guidePrev').onclick = () => show(step - 1)
  next.onclick = () => (step === steps.length - 1 ? end() : show(step + 1))
  get('skipGuide').onclick = end
  guide.oncancel = (e) => {
    e.preventDefault()
    end()
  }
  guide.onkeydown = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault()
      if (!e.repeat && (step > 0 || e.key === 'ArrowRight'))
        (e.key === 'ArrowRight' ? next : get('guidePrev')).click()
    } else if (fromCode(e.code) && !e.metaKey && !e.altKey) {
      e.preventDefault()
      if (
        !step &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.shiftKey &&
        fromCode(e.code).toUpperCase() === centralKey
      )
        play()
    }
  }
  guide.onkeyup = (e) => {
    if (!step && fromCode(e.code)?.toUpperCase() === centralKey) release()
  }
  guide.showModal()
  show(0)
  window.addEventListener('resize', place)
}
