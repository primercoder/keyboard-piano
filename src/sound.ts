import type { Piece } from './performance'
import { noteName } from './mapping'
const samples = Array.from({ length: 30 }, (_, i) => 21 + 3 * i)
type Voice = { gain: GainNode; source: AudioScheduledSourceNode; released: boolean }
const cutoffs = [11500, 2400, 18300]
function impulseResponse(c: BaseAudioContext) {
  const impulse = c.createBuffer(2, c.sampleRate * 1.65, c.sampleRate)
  for (let i = 0; i < 2; i++) {
    const arr = impulse.getChannelData(i)
    for (let j = 0; j < arr.length; j++)
      arr[j] = (Math.random() * 2 - 1) * (1 - j / arr.length) ** 4
  }
  return impulse
}
function makeGraph(c: BaseAudioContext, impulse: AudioBuffer) {
  const output = c.createGain(),
    tone = c.createBiquadFilter()
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.ratio.value = 6
  limiter.attack.value = 0.003
  tone.type = 'lowpass'
  tone.connect(output).connect(limiter).connect(c.destination)
  const room = c.createConvolver(),
    wet = c.createGain()
  room.buffer = impulse
  wet.gain.value = 0.14
  tone.connect(room).connect(wet).connect(output)
  return { tone, output }
}

export class Piano {
  private ctx = new AudioContext({ latencyHint: 'interactive' })
  private buffers = new Map<number, AudioBuffer>()
  private active = new Map<string, Voice>()
  private hands = new Set<Voice>()
  private pedal = false
  private wave = this.ctx.createPeriodicWave(
    new Float32Array(8),
    Float32Array.from([0, 1, 0.39, 0.21, 0.13, 0.06, 0.03, 0.02]),
  )
  private room = impulseResponse(this.ctx)
  private graph = makeGraph(this.ctx, this.room)
  private output = this.graph.output
  private tone = this.graph.tone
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
    this.tone.frequency.setTargetAtTime(cutoffs[i], this.now, 0.02)
  }
  set sustain(on: boolean) {
    this.pedal = on
    if (!on) for (const v of this.hands) if (v.released) this.fade(v)
  }
  play(id: string, n: number, when = this.now, until?: number, velocity = 100) {
    this.unlock()
    this.stop(id, true)
    if (until === undefined && this.hands.size >= 64) this.fade(this.hands.values().next().value!)
    const voice = this.schedule(this.ctx, this.tone, n, when, until, velocity)
    const { gain, source } = voice
    this.active.set(id, voice)
    if (until === undefined) this.hands.add(voice)
    source.onended = () => {
      this.hands.delete(voice)
      if (this.active.get(id) === voice) this.active.delete(id)
      source.disconnect()
      gain.disconnect()
    }
  }
  private schedule(
    c: BaseAudioContext,
    tone: BiquadFilterNode,
    n: number,
    when: number,
    until?: number,
    velocity = 100,
    offset = 0,
  ) {
    const gain = c.createGain()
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
    source.connect(gain).connect(tone)
    if (source instanceof AudioBufferSourceNode)
      source.start(when, offset * source.playbackRate.value)
    else source.start(when)
    if (!buffer) source.stop(when + 5)
    if (until !== undefined) {
      const release = Math.max(when + 0.012, until)
      gain.gain.setTargetAtTime(0, release, 0.105)
      source.stop(release + 0.65)
    }
    return { gain, source, released: false }
  }

  async *render(piece: Piece, rate: number, preset: number, frames: number, hz: number) {
    if (this.buffers.size !== samples.length)
      throw Error('请等待钢琴采样加载完成，或检查系统 MP3 解码支持')
    // Reconstruct the preceding release and convolution tail before each block.
    const block = hz * 15
    let room = this.room.sampleRate === hz ? this.room : undefined
    for (let start = 0; start < frames; start += block) {
      const end = Math.min(frames, start + block),
        origin = Math.max(0, start - hz * 3)
      const c = new OfflineAudioContext(2, end - origin, hz)
      room ??= impulseResponse(c)
      const { tone, output } = makeGraph(c, room)
      tone.frequency.value = cutoffs[preset]
      output.gain.value = 0.78 * 1.5
      for (const n of piece.notes) {
        const at = n.at / (1000 * rate) - origin / hz
        if (at >= c.length / hz) break
        const off = (n.ringUntil ?? n.off) / (1000 * rate) - origin / hz
        if (off <= 0) continue
        this.schedule(c, tone, n.pitch, Math.max(0, at), off, n.velocity, Math.max(0, -at))
      }
      yield { buffer: await c.startRendering(), skip: start - origin }
    }
  }
  private fade(v: Voice, fast = false) {
    const t = this.now
    this.hands.delete(v)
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
  releaseHands() {
    for (const [id, voice] of this.active) if (this.hands.has(voice)) this.active.delete(id)
    for (const v of this.hands) this.fade(v, true)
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
