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
  private step = 0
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
        if (this.length && this.playing()) this.show(this.focus)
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
    this.track.innerHTML = ''
  }
  reset(length: number, index: number) {
    this.stopAnimation()
    this.length = length
    this.focus = this.cursor = index
    this.browsing = false
    clearTimeout(this.resume)
    this.bar.max = String(length - 1)
    this.layout()
  }
  private layout() {
    if (!this.length) return
    this.track.innerHTML = this.tile(0) + this.tile(0)
    this.step =
      this.track.children[1].getBoundingClientRect().left -
      this.track.children[0].getBoundingClientRect().left
    const gap = parseFloat(getComputedStyle(this.track).columnGap) || 0
    this.range = Math.max(0, this.length * this.step - gap - this.track.clientWidth + 2)
    this.first = -1
    this.draw(this.cursor)
    this.bar.disabled = this.fits()
  }
  private draw(i: number) {
    this.cursor = i
    const width = this.track.clientWidth
    const left = (this.range * i) / Math.max(1, this.length - 1)
    const start = Math.max(0, Math.floor(left / this.step) - 8)
    const end = Math.min(this.length, Math.ceil((left + width) / this.step) + 8)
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
      ;(this.track.firstElementChild as HTMLElement).style.marginLeft =
        this.first * this.step + 'px'
      ;(this.track.lastElementChild as HTMLElement).style.marginRight =
        (this.length - this.last) * this.step + 'px'
      this.mark()
    }
    this.track.scrollLeft = left
    this.bar.value = String(i)
  }
  private mark() {
    this.track.querySelector('.current')?.classList.remove('current')
    this.track.querySelector('[data-i="' + this.focus + '"]')?.classList.add('current')
  }
  show(i: number, force = false) {
    this.focus = i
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
