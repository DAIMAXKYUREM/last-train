import type { Frame } from './City'

/**
 * Rain when it falls, footsteps and an electric motor, synthesised on the spot: nothing to
 * download and nothing to license. Off until asked for.
 */
export class Sound {
  private ctx: AudioContext
  private out: GainNode
  private hum: GainNode
  private rain: GainNode
  private osc: OscillatorNode[] = []
  private noise: AudioBuffer
  private walked = 0
  private px = 0
  private pz = 0

  constructor() {
    const c = (this.ctx = new AudioContext())
    this.out = c.createGain()
    this.out.gain.value = 0
    this.out.gain.linearRampToValueAtTime(0.7, c.currentTime + 1.2)
    this.out.connect(c.destination)
    this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.rain = c.createGain()
    this.rain.gain.value = 0
    this.rain.connect(this.out)
    for (const [type, freq, level] of [['highpass', 1800, 0.022], ['lowpass', 420, 0.05]] as const) {
      const s = c.createBufferSource()
      s.buffer = this.noise
      s.loop = true
      const f = c.createBiquadFilter()
      f.type = type
      f.frequency.value = freq
      const g = c.createGain()
      g.gain.value = level
      // The low one is the city itself, which never stops.
      s.connect(f).connect(g).connect(type === 'highpass' ? this.rain : this.out)
      s.start()
    }
    this.hum = c.createGain()
    this.hum.gain.value = 0
    const lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 900
    this.hum.connect(lp).connect(this.out)
    for (const type of ['sawtooth', 'triangle'] as const) {
      const o = c.createOscillator()
      o.type = type
      o.connect(this.hum)
      o.start()
      this.osc.push(o)
    }
  }

  private step(level: number) {
    const c = this.ctx
    const s = c.createBufferSource()
    s.buffer = this.noise
    const f = c.createBiquadFilter()
    f.type = 'bandpass'
    f.frequency.value = 500 + Math.random() * 350
    const g = c.createGain()
    g.gain.setValueAtTime(level, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0005, c.currentTime + 0.11)
    s.connect(f).connect(g).connect(this.out)
    s.start(0, Math.random() * 2, 0.13)
  }

  /** A knock: low thump, bright crack, both louder with speed. */
  private thump(v: number) {
    const c = this.ctx
    const o = c.createOscillator()
    const g = c.createGain()
    const k = Math.min(0.5, v * 0.035)
    o.frequency.setValueAtTime(150, c.currentTime)
    o.frequency.exponentialRampToValueAtTime(42, c.currentTime + 0.16)
    g.gain.setValueAtTime(k, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0005, c.currentTime + 0.24)
    o.connect(g).connect(this.out)
    o.start()
    o.stop(c.currentTime + 0.25)
    this.step(k * 0.7)
  }

  frame(f: Frame, mode: 'walk' | 'board' | 'car') {
    const t = this.ctx.currentTime
    const v = f.speed
    if (f.hit > 1.5) this.thump(f.hit)
    if (f.pulse) this.thump(12)
    this.rain.gain.setTargetAtTime(f.rain, t, 0.4)
    const on = mode === 'car' ? 0.035 + v * 0.0016 : mode === 'board' ? Math.min(0.03, v * 0.004) : 0
    this.hum.gain.setTargetAtTime(on, t, 0.12)
    const base = mode === 'car' ? (f.air ? 104 + v * 6 : 46 + v * 11) : 120 + v * 14
    this.osc[0].frequency.setTargetAtTime(base, t, 0.06)
    this.osc[1].frequency.setTargetAtTime(base * 2.01, t, 0.06)
    if (mode === 'walk') {
      this.walked += Math.min(1, Math.hypot(f.x - this.px, f.z - this.pz))
      if (this.walked > 0.95) {
        this.walked = 0
        this.step(0.12)
      }
    }
    this.px = f.x
    this.pz = f.z
  }

  close() {
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1)
    setTimeout(() => this.ctx.close(), 500)
  }
}
