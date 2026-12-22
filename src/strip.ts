import { tileWidth } from './timeline'
// Virtualize long scores so a fast passage costs the same as a short melody.
export class ScoreStrip {
  private length = 0
  private focus = 0
  private cursor = 0
  private holding = false
  private browsing = false
  private resume = 0
  private first = -1
  private last = -1
  private x: number[] = []
  private marks: number[] = []
  private range = 0
  private animation = 0
  private goal = 0
  private slide?: { x: number; left: number; id: number }
  private moved = false
  constructor(
    private track: HTMLElement,
    private bar: HTMLInputElement,
    private tile: (index: number) => string,
    private playing: () => boolean,
    private seek: (index: number) => void,
  ) {
    bar.onpointerdown = (e) => {
      bar.setPointerCapture(e.pointerId)
      this.stopAnimation()
      this.holding = true
      this.defer()
    }
    const release = () => {
      this.holding = false
      this.defer()
    }
    bar.onpointerup = bar.onpointercancel = bar.onlostpointercapture = release
    bar.oninput = () => this.browse(+bar.value)
    track.onwheel = (e) => {
      if (this.fits() || e.ctrlKey) return
      e.preventDefault()
      this.movePixels(
        (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 24 : 1),
        true,
      )
    }
    track.onpointerdown = (e) => {
      this.moved = false
      if (this.fits() || e.button !== 0) return
      this.slide = { x: e.clientX, left: track.scrollLeft, id: e.pointerId }
      this.stopAnimation()
      this.holding = true
      this.defer()
    }
    track.onpointermove = (e) => {
      const start = this.slide
      if (!start || start.id !== e.pointerId || (!this.moved && Math.abs(e.clientX - start.x) < 4))
        return
      this.moved = true
      track.setPointerCapture(e.pointerId)
      this.movePixels(start.left + start.x - e.clientX - track.scrollLeft)
    }
    const end = (e: PointerEvent) => {
      if (this.slide?.id === e.pointerId) {
        this.slide = undefined
        release()
      }
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
    track.onclick = (e) => {
      const i = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i
      if (this.length && !this.moved && i !== undefined) this.seek(+i)
      this.moved = false
    }
    new ResizeObserver(() => this.layout()).observe(track)
  }
  private movePixels(delta: number, smooth = false) {
    const from = smooth && this.browsing && this.animation ? this.goal : this.cursor
    const next = from + (delta * (this.length - 1)) / this.range
    this.browse(Math.max(0, Math.min(this.length - 1, next)), smooth)
  }
  private fits() {
    return !this.length || !this.range
  }
  private stopAnimation() {
    cancelAnimationFrame(this.animation)
    this.animation = 0
  }
  private glide(i: number) {
    this.goal = i
    if (this.animation) return
    let last = performance.now()
    const step = (now: number) => {
      const distance = this.goal - this.cursor
      if ((Math.abs(distance) * this.range) / Math.max(1, this.length - 1) < 0.5) {
        this.animation = 0
        this.draw(this.goal)
        return
      }
      this.draw(this.cursor + distance * (1 - Math.exp(-Math.max(0, now - last) / 64)))
      last = now
      this.animation = requestAnimationFrame(step)
    }
    this.animation = requestAnimationFrame(step)
  }
  private defer() {
    this.browsing = true
    clearTimeout(this.resume)
    if (!this.holding)
      this.resume = window.setTimeout(() => {
        this.browsing = false
        if (this.length && this.playing()) this.show(this.focus, false, this.marks)
      }, 3000)
  }
  private browse(i: number, smooth = false) {
    this.defer()
    if (smooth) this.glide(i)
    else {
      this.stopAnimation()
      this.draw(i)
    }
  }
  live() {
    this.stopAnimation()
    clearTimeout(this.resume)
    this.length = 0
    this.track.style.removeProperty('--end')
    this.track.innerHTML = ''
  }
  reset(x: number[], index: number) {
    // The other lane can restart at the same onset after several chord tones.
    // Search the monotone right edge, while each tile keeps its actual position.
    let edge = 0
    this.x = x.map((left) => (edge = Math.max(edge, left)))
    const length = x.length
    this.stopAnimation()
    this.length = length
    this.focus = index
    this.cursor = this.offset(index)
    this.browsing = false
    clearTimeout(this.resume)
    this.bar.max = String(length - 1)
    this.layout()
  }
  private layout() {
    if (!this.length) return
    this.range = Math.max(0, this.x[this.length - 1] + tileWidth - this.track.clientWidth)
    this.first = -1
    this.draw(this.cursor)
    this.bar.disabled = this.fits()
  }
  private draw(i: number) {
    this.cursor = i
    const width = this.track.clientWidth
    const left = (this.range * i) / Math.max(1, this.length - 1)
    const find = (px: number) => {
      let lo = 0,
        hi = this.length
      while (lo < hi) {
        const mid = (lo + hi) >>> 1
        if (this.x[mid] < px) lo = mid + 1
        else hi = mid
      }
      return lo
    }
    const start = Math.max(0, find(left - tileWidth) - 8)
    const end = Math.min(this.length, find(left + width) + 8)
    if (
      this.first < 0 ||
      start < this.first ||
      end > this.last ||
      start > this.first + 40 ||
      end < this.last - 40
    ) {
      this.first = Math.max(0, start - 20)
      this.last = Math.min(this.length, end + 20)

      const tiles = []
      for (let j = this.first; j < this.last; j++) tiles.push(this.tile(j))
      this.track.innerHTML = tiles.join('')
      this.track.style.setProperty('--end', this.x[this.length - 1] + tileWidth - 1 + 'px')
      this.mark()
    }
    this.track.scrollLeft = left
    this.bar.value = String(i)
  }
  private offset(i: number) {
    return (this.x[i] * (this.length - 1)) / Math.max(1, this.x[this.length - 1])
  }
  private mark() {
    this.track.querySelectorAll('.current').forEach((el) => el.classList.remove('current'))
    for (const j of this.marks)
      this.track.querySelector('[data-i="' + j + '"]')?.classList.add('current')
  }
  show(index: number, force = false, marks = [index]) {
    this.focus = index
    this.marks = marks
    const i = this.offset(index)
    if (force) {
      clearTimeout(this.resume)
      this.browsing = false
    }
    this.mark()
    if (this.browsing) return
    if (!force && this.playing() && !this.fits()) this.glide(i)
    else {
      this.stopAnimation()
      this.draw(i)
    }
  }
}
