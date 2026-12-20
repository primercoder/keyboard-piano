// Static, seeded illustration. Redraw only when the song panel changes size.
export function landscape(canvas: HTMLCanvasElement) {
  const c = canvas.getContext('2d')!
  function paint() {
    const dark = document.documentElement.classList.contains('dark')
    let seed = 1293
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const scale = Math.min(w / 1180, h / 228)
    const width = w / scale,
      H = h / scale
    canvas.width = w * 2
    canvas.height = h * 2
    c.scale(2 * scale, 2 * scale)
    const X = width * 0.7
    function gradient(top: number, bottom: number, colors: string[]) {
      const g = c.createLinearGradient(0, top, 0, bottom)
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
      return g
    }
    function disk(x: number, y: number, r: number, color: string) {
      c.beginPath()
      c.arc(x, y, r, 0, Math.PI * 2)
      c.fillStyle = color
      c.fill()
    }
    function line(x: number, y: number, a: number, b: number, color: string, size: number) {
      c.strokeStyle = color
      c.lineWidth = size
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(a, b)
      c.stroke()
    }
    function path(d: string, color: string) {
      c.fillStyle = color
      c.fill(new Path2D(d))
    }
    const lake = H * 0.63,
      sun = lake - 61
    c.fillStyle = gradient(
      0,
      lake,
      dark
        ? ['#131b44', '#3b4382', '#8379c3', '#f5bfd8']
        : ['#a99ee4', '#e2c5ef', '#ffded2', '#ffefcf'],
    )
    c.fillRect(0, 0, width, H)
    const glow = c.createRadialGradient(X, sun, 15, X, sun, 226)
    glow.addColorStop(0, dark ? '#deedff' : '#ffeec3')
    glow.addColorStop(0.36, dark ? '#babbfd4a' : '#ffd7b2a6')
    glow.addColorStop(1, dark ? '#dcc5ff00' : '#ffcba100')
    c.fillStyle = glow
    c.fillRect(0, 0, width, lake)
    for (let i = 0; i < 90; i++) {
      const x = rnd() * width,
        y = rnd() * lake * 0.84
      c.fillStyle = '#fff1e62e'
      c.beginPath()
      c.ellipse(x, y, rnd() * 92 + 5, rnd() * 2 + 0.25, -0.06, 0, Math.PI * 2)
      c.fill()
    }
    disk(X, sun, 29, '#fffbea')
    for (let i = 0; i < 110; i++) disk(rnd() * width, rnd() * lake, 0.4 + rnd() * 0.85, '#fffeefbc')
    c.fillStyle = gradient(
      lake,
      H,
      dark ? ['#b794d6', '#5d5aa0', '#202450'] : ['#ffdbca', '#d4b5e0', '#9385d1'],
    )
    c.fillRect(0, lake, width, H)
    for (let i = 0; i < 710; i++) {
      const y = lake + rnd() * (H - lake)
      const x = i < 300 ? X + (rnd() - 0.5) * (40 + 2 * (y - lake)) * rnd() : rnd() * width
      line(x, y, x + rnd() * 28, y, i < 300 ? '#fff6d69c' : '#ffefef49', rnd() * 1.9)
    }
    function fir(x: number, y: number, s: number, color: string) {
      line(x, y, x, y - s, color, s * 0.018)
      for (let j = 0; j < 18; j++) {
        const t = j / 18
        const Y = y - s + t * s * 0.83,
          r = s * (0.018 + t * 0.16) * (0.6 + rnd() * 0.6)
        path(`M${x} ${Y}l${-r} ${s * 0.14}l${r} ${-s * 0.04}l${r * 0.86} ${s * 0.06}Z`, color)
      }
    }
    const layers = dark
      ? ['#9380bf', '#756bb0', '#59599c', '#404680', '#2d346d', '#19234f']
      : ['#e3b7ce', '#c39fca', '#a78ac1', '#846fba', '#6055a3', '#413674']
    layers.forEach((color, j) => {
      for (const side of [-1, 1]) {
        let y = lake - 19 + j * 8,
          noise = 0
        const start = X + side * (j * 51 - 112 + (side === 1 ? j * 7 : 0))
        const floor = lake + j * 4
        for (let i = 0; i < width; i++) {
          const x = start + side * i
          if (x < 0 || x > width) break
          noise = noise * 0.965 + (rnd() - 0.5) * 2.6
          y =
            floor -
            (0.15 + j * 0.019) * i +
            Math.sin(i * 0.024 + j * 9) * Math.min(i / 10, 10) +
            Math.sin(i * 0.056) * 2 +
            noise
          c.fillStyle = color
          c.fillRect(x, y, 1.35, Math.max(0.5, floor - y))
          if (j >= 3 && rnd() < 0.6) fir(x, y + 2, rnd() * (j - 2) * Math.min(i / 16, 10), color)
        }
      }
    })
    for (let i = 0; i < 7; i++) {
      const x = X - 75 - rnd() * 176,
        y = lake - 72 - rnd() * 59,
        s = 0.35 + rnd() * 0.58
      c.save()
      c.translate(x, y)
      c.rotate(rnd() * 0.54 - 0.34)
      c.scale(s, s)
      path('M-10 -4Q-3 -4 0 0Q4 -6 12 -6Q3 -4 0 3Q-4 -2 -10 -4', '#594878')
      c.restore()
    }
    const ink = dark ? '#0d112c' : '#28234a'
    const px = X + width * 0.125,
      py = H * 0.824
    c.fillStyle = ink
    c.beginPath()
    c.moveTo(px - 106, H)
    for (let i = -106; i < width - px + 2; i++) {
      const y =
        py -
        2 +
        Math.max(0, -i - 47) * 0.54 -
        Math.max(0, i - 100) * 0.16 +
        Math.sin(i * 0.07) * 2 +
        rnd() * 3
      c.lineTo(px + i, y)
    }
    c.lineTo(width, H)
    c.fill()
    for (let i = 0; i < 230; i++) {
      const x = px + 114 + rnd() * (width - px - 114)
      fir(x, py, 8 + Math.pow((x - px - 114) / (width - px - 114), 1.55) * rnd() * 166, ink)
    }
    // Raised grand piano lid, rim, music desk, tapered legs and pedal lyre
    c.save()
    c.translate(px, py)
    path('M-5 -54L109 -53Q126 -52 118 -37L107 -31L11 -33L-6 -39Z', ink)
    path('M-5 -57L10 -60L90 -108Q95 -111 102 -106L111 -99L15 -55L-5 -54Z', ink)
    line(85, -54, 66, -83, ink, 2.7)
    path(
      'M4 -40L13 -39L11 0H7ZM98 -36L106 -36L104 -1H101ZM27 -35H34L31 -5H29ZM38 -34H53L48 -29L47 -10H50V-7H37V-10H41L42 -29Z',
      ink,
    )
    for (const x of [9, 103, 30]) disk(x, 0, 2.7, ink)
    path('M-7 -51H8V-47H-7ZM10 -54L13 -72H28L20 -54Z', ink)
    line(-4, -48, 9, -48, '#ecc1d9', 1.7)
    line(12, -51, 116, -51, '#775987', 1)
    line(44, -8, 35, -6, ink, 2)
    path('M-50 -26H-19V-20H-50ZM-47 -21H-43L-45 0H-48ZM-26 -21H-22L-21 0H-24Z', ink)
    c.restore()
    for (let i = 0; i < 400; i++) {
      const x = px - 85 + rnd() * 34,
        y = py - 1 + Math.max(0, px - x - 47) * 0.55 + rnd() * 6
      line(x, y, x + rnd() * 8 - 4, y - rnd() * 12, ink, 1)
    }
    const veil = c.createLinearGradient(0, 0, width * 0.72, 0)
    veil.addColorStop(0, dark ? '#1e203e' : '#ece8ff')
    veil.addColorStop(0.35, dark ? '#212443fa' : '#ebe6fffa')
    veil.addColorStop(0.57, dark ? '#262953ed' : '#e9e2ffdf')
    veil.addColorStop(0.85, dark ? '#282a5933' : '#e5daff31')
    veil.addColorStop(1, dark ? '#37306700' : '#ede6ff00')
    c.fillStyle = veil
    c.fillRect(0, 0, width, H)
  }
  new ResizeObserver(paint).observe(canvas)
  return paint
}
