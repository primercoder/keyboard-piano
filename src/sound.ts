import { noteName } from './mapping'
const samples = Array.from({ length: 30 }, (_, i) => 21 + 3 * i)
type Voice = { gain: GainNode; source: AudioScheduledSourceNode; released: boolean }
export class Piano {
  private ctx = new AudioContext({ latencyHint: 'interactive' })
  private buffers = new Map<number, AudioBuffer>()
  private output = this.ctx.createGain()
  private tone = this.ctx.createBiquadFilter()
  private active = new Map<string, Voice>()
  private all = new Set<Voice>()
  private pedal = false
  private wave = this.ctx.createPeriodicWave(
    new Float32Array(8),
    Float32Array.from([0, 1, 0.39, 0.21, 0.13, 0.06, 0.03, 0.02]),
  )
  constructor() {
    const c = this.ctx
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -9
    limiter.ratio.value = 6
    limiter.attack.value = 0.003
    this.tone.type = 'lowpass'
    this.tone.connect(this.output).connect(limiter).connect(c.destination)
    const room = c.createConvolver(),
      wet = c.createGain()
    const impulse = c.createBuffer(2, c.sampleRate * 1.65, c.sampleRate)
    for (let i = 0; i < 2; i++) {
      const arr = impulse.getChannelData(i)
      for (let j = 0; j < arr.length; j++)
        arr[j] = (Math.random() * 2 - 1) * (1 - j / arr.length) ** 4
    }
    room.buffer = impulse
    wet.gain.value = 0.14
    this.tone.connect(room).connect(wet).connect(this.output)
  }
  async load() {
    const results = await Promise.allSettled(
      samples.map(async (n) => {
        const res = await fetch('/samples/' + noteName(n).replace('♯', 's') + '.mp3')
        if (!res.ok) throw Error(res.statusText)
        this.buffers.set(n, await this.ctx.decodeAudioData(await res.arrayBuffer()))
      }),
    )
    return results.filter((r) => r.status === 'rejected').length
  }
  get now() {
    return this.ctx.currentTime
  }
  unlock() {
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }
  volume(v: number) {
    this.output.gain.setTargetAtTime(v * 1.5, this.now, 0.01)
  }
  preset(i: number) {
    this.tone.frequency.setTargetAtTime([11500, 2400, 18300][i], this.now, 0.02)
  }
  set sustain(on: boolean) {
    this.pedal = on
    if (!on) for (const v of this.all) if (v.released) this.fade(v)
  }
  play(id: string, n: number, when = this.now, until?: number, velocity = 100) {
    this.unlock()
    this.stop(id, true)
    if (this.all.size >= 64) this.fade(this.all.values().next().value!)
    const c = this.ctx,
      gain = c.createGain()
    const nearest = Math.round((n - 21) / 3) * 3 + 21
    const buffer = this.buffers.get(nearest)
    let source: AudioScheduledSourceNode
    if (buffer) {
      const s = c.createBufferSource()
      s.buffer = buffer
      s.playbackRate.value = 2 ** ((n - nearest) / 12)
      gain.gain.value = (0.86 * velocity) / 100
      source = s
    } else {
      const s = c.createOscillator()
      s.setPeriodicWave(this.wave)
      s.frequency.value = 440 * 2 ** ((n - 69) / 12)
      gain.gain
        .setValueAtTime(0, when)
        .linearRampToValueAtTime(0.21, when + 0.006)
        .exponentialRampToValueAtTime(0.0001, when + 5)
      source = s
    }
    const voice = { gain, source, released: false }
    this.active.set(id, voice)
    this.all.add(voice)
    source.onended = () => {
      this.all.delete(voice)
      if (this.active.get(id) === voice) this.active.delete(id)
      source.disconnect()
      gain.disconnect()
    }
    source.connect(gain).connect(this.tone)
    source.start(when)
    if (!buffer) source.stop(when + 5)
    if (until !== undefined) {
      const release = Math.max(when + 0.012, until)
      gain.gain.setTargetAtTime(0, release, 0.105)
      source.stop(release + 0.65)
    }
  }
  private fade(v: Voice, fast = false) {
    const t = this.now
    this.all.delete(v)
    v.gain.gain.cancelScheduledValues(t)
    v.gain.gain.setTargetAtTime(0, t, fast ? 0.012 : 0.105)
    v.source.stop(t + (fast ? 0.065 : 0.65))
  }
  stop(id: string, force = false, ignorePedal = false) {
    const v = this.active.get(id)
    if (!v) return
    this.active.delete(id)
    if (!force && !ignorePedal && this.pedal) v.released = true
    else this.fade(v, force)
  }
  silence() {
    for (const v of this.all) this.fade(v, true)
    this.active.clear()
  }
  tick(t: number) {
    const c = this.ctx,
      s = c.createOscillator(),
      g = c.createGain()
    s.frequency.value = 1100
    g.gain.setValueAtTime(0.2, t).exponentialRampToValueAtTime(0.001, t + 0.048)
    s.connect(g).connect(this.output)
    s.start(t)
    s.stop(t + 0.05)
  }
}
