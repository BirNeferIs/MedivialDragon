import BakeWorker from './bake.worker.ts?worker&inline'
import type { Vector3 } from 'three/webgpu'
import type { Cue, GameAudio, Mix } from '../audio-api'
import { clamp, sites, smooth } from '../land'
import { defaults } from '../settings'
import { noise, synthesize, toBuffer, type Effect } from './foley'

type Channel = 'dragon' | 'breath' | 'wind' | 'music' | 'ui'
type Source = Pick<Vector3, 'x' | 'y' | 'z'>
type Acoustic = {
  pos: Source
  pan: PannerNode
  source: AudioBufferSourceNode
  filter: BiquadFilterNode
  pitch: number
}

const channel: Record<Effect, Channel> = {
  start: 'ui',
  click: 'ui',
  quest: 'ui',
  roar: 'dragon',
  arrow: 'dragon',
  reins: 'dragon',
  wing: 'dragon',
  land: 'dragon',
  hit: 'dragon',
  ice: 'breath',
  fire: 'breath',
  steam: 'breath',
  shard: 'breath',
  crack: 'breath',
  shock: 'breath',
  oil: 'wind',
  launch: 'wind',
  smash: 'wind',
}
const gain: Record<Effect, number> = {
  start: 0.49,
  click: 0.34,
  quest: 0.57,
  roar: 0.81,
  arrow: 0.9,
  reins: 0.45,
  wing: 0.65,
  land: 0.89,
  hit: 0.8,
  ice: 0.66,
  fire: 0.78,
  steam: 0.75,
  shard: 0.19,
  crack: 0.18,
  shock: 1.02,
  oil: 1.35,
  launch: 1.05,
  smash: 1.1,
}
const tau = 2 * Math.PI

function fade(param: AudioParam, value: number, now: number, ease = 0.041) {
  param.setTargetAtTime(value, now, ease)
}

function canyon(ctx: AudioContext) {
  // Impulse timings correspond to early stone-wall reflections at 19–68m,
  // followed by a diffuse stereo tail. No feedback loop remains after decay.
  const len = Math.round(ctx.sampleRate * 1.8)
  const impulse = ctx.createBuffer(2, len, ctx.sampleRate)
  const rand = noise(1278)
  for (let side = 0; side < 2; side++) {
    const a = impulse.getChannelData(side)
    let v = 0
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate
      v = 0.67 * v + 0.33 * rand()
      if (t > 0.049) a[i] = v * 0.08 * Math.exp(-3.5 * t)
    }
    for (const delay of [0.056, 0.117, 0.193, 0.26, 0.417]) {
      const index = Math.floor((delay + rand() * 0.006) * ctx.sampleRate)
      a[index] += 0.61 * Math.exp(-4.9 * delay)
    }
  }
  const node = ctx.createConvolver()
  node.normalize = false
  node.buffer = impulse
  return node
}

/** A filtered loop has no audio-thread JS and no work on the main thread
 * beyond changing its gain/cutoff as flight conditions change. */
class Air {
  readonly filter: BiquadFilterNode
  readonly level: GainNode
  constructor(
    ctx: AudioContext,
    white: AudioBuffer,
    bus: AudioNode,
    pitch: number,
    pan: number,
    type: BiquadFilterType,
    q: number,
  ) {
    const source = ctx.createBufferSource()
    source.buffer = white
    source.loop = true
    source.playbackRate.value = pitch
    this.filter = ctx.createBiquadFilter()
    this.filter.type = type
    this.filter.Q.value = q
    this.level = ctx.createGain()
    this.level.gain.value = 0
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    source.connect(this.filter).connect(this.level).connect(stereo).connect(bus)
    source.start(0, white.duration * Math.random())
  }
  change(at: number, level: number, hz: number, ease = 0.075) {
    fade(this.filter.frequency, hz, at, ease)
    fade(this.level.gain, level, at, ease)
  }
}

class Mixer {
  readonly master: GainNode
  readonly effects: GainNode
  readonly room: GainNode
  readonly buses: Record<Channel, GainNode>
  readonly gust: Air
  readonly sand: Air
  readonly howl: Air
  readonly surf: Air
  readonly embers: Air
  readonly flame: Air
  readonly frost: Air
  readonly breath: Air
  readonly voices = new Map<AudioBufferSourceNode, Acoustic | undefined>()
  readonly samples = new Map<Effect, AudioBuffer>()
  private readonly abort = new AbortController()
  private baker?: Worker

  constructor(readonly ctx: AudioContext) {
    this.master = ctx.createGain()
    this.master.gain.value = 0
    const ceiling = ctx.createDynamicsCompressor()
    ceiling.threshold.value = -6
    ceiling.knee.value = 6
    ceiling.ratio.value = 13
    ceiling.attack.value = 0.002
    ceiling.release.value = 0.15
    this.master.connect(ceiling).connect(ctx.destination)

    this.effects = ctx.createGain()
    this.effects.connect(this.master)
    this.room = ctx.createGain()
    this.room.gain.value = 0.16
    const dry = ctx.createGain()
    dry.connect(this.effects)
    dry.connect(canyon(ctx)).connect(this.room).connect(this.effects)
    const bus = (destination: AudioNode) => {
      const node = ctx.createGain()
      node.connect(destination)
      return node
    }
    this.buses = {
      dragon: bus(dry),
      breath: bus(dry),
      wind: bus(dry),
      music: bus(this.master),
      ui: bus(this.master),
    }

    const white = ctx.createBuffer(1, 4 * ctx.sampleRate, ctx.sampleRate)
    const samples = white.getChannelData(0)
    const rand = noise(472)
    for (let i = 0; i < samples.length; i++) samples[i] = rand()
    this.gust = new Air(ctx, white, this.buses.wind, 0.89, -0.34, 'lowpass', 0.28)
    this.sand = new Air(ctx, white, this.buses.wind, 1.05, 0.47, 'bandpass', 1.38)
    this.howl = new Air(ctx, white, this.buses.wind, 0.8, -0.1, 'bandpass', 12)
    this.surf = new Air(ctx, white, this.buses.wind, 0.93, 0.23, 'lowpass', 0.47)
    this.embers = new Air(ctx, white, this.buses.wind, 0.81, -0.34, 'bandpass', 0.76)
    this.flame = new Air(ctx, white, this.buses.breath, 0.73, -0.16, 'lowpass', 0.75)
    this.frost = new Air(ctx, white, this.buses.breath, 1.12, 0.13, 'bandpass', 3)
    this.breath = new Air(ctx, white, this.buses.breath, 1, 0.13, 'bandpass', 0.85)
    void this.score()
    try {
      const baker = new BakeWorker()
      this.baker = baker
      const effects = Object.keys(channel)
      let remaining = effects.length
      baker.onmessage = ({ data }) => {
        if (this.abort.signal.aborted) return
        if (!this.samples.has(data.effect)) this.samples.set(data.effect, toBuffer(ctx, data.samples))
        if (--remaining === 0) baker.terminate()
      }
      baker.onerror = () => baker.terminate()
      baker.postMessage(effects)
    } catch {
      // Embedded hosts may restrict workers. First use still populates the cache.
    }
  }

  private async score() {
    // A locally decoded sample-accurate loop avoids MediaElement seeking gaps.
    try {
      const response = await fetch(import.meta.env.VITE_SCORE_URI ?? import.meta.env.BASE_URL + 'khazri.mp3', {
        signal: this.abort.signal,
      })
      if (!response.ok) return
      const buf = await this.ctx.decodeAudioData(await response.arrayBuffer())
      if (this.abort.signal.aborted) return
      const fadeLen = Math.min(Math.floor(buf.length / 4), Math.round(buf.sampleRate * 1.3))
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const a = buf.getChannelData(c)
        for (let i = 0; i < fadeLen; i++) {
          const k = 0.5 * (1 - Math.cos((Math.PI * i) / fadeLen))
          a[i] *= k
          a[buf.length - i - 1] *= k
        }
      }
      const music = this.ctx.createBufferSource()
      music.buffer = buf
      music.loop = true
      music.connect(this.buses.music)
      music.start()
    } catch {
      // Decoding failure or page teardown must not prevent playable audio FX.
    }
  }

  dispose() {
    this.abort.abort()
    this.baker?.terminate()
    this.voices.clear()
    this.samples.clear()
    void this.ctx.close().catch(() => {})
  }
}

export class Sound implements GameAudio {
  private mix: Mix = defaults.mix
  private muted = false
  private mixer?: Mixer
  private readonly ear = { x: 0, y: 0, z: 0 }
  private yaw = 0
  private speed = 0
  private phase = 0.42
  private paused = false
  private strain = 0
  private nextCrack = 0
  private nextCreak = 0
  private nextSpark = 0
  private previous: 'fire' | 'ice' | null = null
  private readonly last: Partial<Record<Effect, number>> = {}
  private readonly random = noise(732)

  start() {
    if (!this.mixer) {
      if (typeof AudioContext === 'undefined') return
      try {
        this.mixer = new Mixer(new AudioContext({ latencyHint: 'interactive' }))
      } catch {
        return
      }
      this.configure(this.mix, this.muted)
      document.addEventListener('visibilitychange', this.visibility)
      window.addEventListener('pagehide', this.onHide)
    }
    if (this.mixer.ctx.state !== 'running') this.visibility()
  }

  private visibility = () => {
    const c = this.mixer?.ctx
    if (!c || c.state === 'closed') return
    if (document.hidden) void c.suspend().catch(() => {})
    else void c.resume().catch(() => {})
  }
  private onHide = (e: PageTransitionEvent) => {
    if (!e.persisted) this.dispose()
  }
  dispose() {
    document.removeEventListener('visibilitychange', this.visibility)
    window.removeEventListener('pagehide', this.onHide)
    this.mixer?.dispose()
    this.mixer = undefined
  }

  configure(mix: Mix, muted: boolean) {
    this.mix = mix
    this.muted = muted
    const m = this.mixer
    if (!m) return
    const now = m.ctx.currentTime
    const volume = (v: number) => (Number.isFinite(v) ? clamp(v) : 0)
    fade(m.master.gain, muted ? 0 : volume(mix.master), now, 0.012)
    for (const k of ['dragon', 'wind', 'breath', 'music'] as const)
      fade(m.buses[k].gain, volume(mix[k]) * (k === 'music' ? 1.52 : 1), now)
    for (const v of m.voices.values()) if (v) v.pan.panningModel = mix.binaural ? 'HRTF' : 'equalpower'
  }

  play(cue: Cue, at?: Vector3) {
    this.emit(cue, at)
  }

  private emit(effect: Effect, at?: Source, level = 1, pan = 0) {
    const m = this.mixer
    if (!m || this.muted || document.hidden || (this.paused && channel[effect] !== 'ui')) return
    const ctx = m.ctx,
      now = ctx.currentTime
    // Coalesce chain reactions and automatic ability updates to protect the bus.
    if (now - (this.last[effect] ?? -1) < 0.064 || m.voices.size >= 32) return
    this.last[effect] = now
    const voice = ctx.createBufferSource()
    if (!m.samples.has(effect)) m.samples.set(effect, toBuffer(ctx, synthesize(effect)))
    voice.buffer = m.samples.get(effect)!
    const pitch = channel[effect] === 'ui' ? 1 : 1 + 0.086 * this.random()
    voice.playbackRate.value = pitch
    const vol = ctx.createGain()
    vol.gain.value = gain[effect] * level
    vol.connect(m.buses[channel[effect]])
    let acoustic: Acoustic | undefined
    if (at) {
      const spatial = ctx.createPanner()
      spatial.panningModel = this.mix.binaural ? 'HRTF' : 'equalpower'
      spatial.distanceModel = 'inverse'
      spatial.refDistance = 32
      spatial.rolloffFactor = 0.32
      const filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.Q.value = 0.1
      acoustic = { pos: { x: at.x, y: at.y, z: at.z }, source: voice, pan: spatial, filter, pitch }
      this.spatialize(acoustic, now)
      voice.connect(filter).connect(spatial).connect(vol)
    } else if (pan) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      voice.connect(stereo).connect(vol)
    } else voice.connect(vol)
    m.voices.set(voice, acoustic)
    voice.onended = () => {
      m.voices.delete(voice)
      voice.disconnect()
      vol.disconnect()
      acoustic?.pan.disconnect()
      acoustic?.filter.disconnect()
    }
    voice.start()
  }

  private spatialize(a: Acoustic, now: number) {
    // World axes match Flight.forward. Keep the Web Audio listener at its
    // default origin and rotate the relative vector into ear space.
    const dx = a.pos.x - this.ear.x,
      dy = a.pos.y - this.ear.y,
      dz = a.pos.z - this.ear.z
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw)
    const x = c * dx - s * dz,
      z = s * dx + c * dz
    const d = Math.hypot(dx, dy, dz)
    a.pan.positionX.value = x
    a.pan.positionY.value = dy
    a.pan.positionZ.value = d < 0.1 ? -1 : z
    const approach = (-this.speed * z) / Math.max(1, d)
    fade(a.source.playbackRate, a.pitch * clamp(1 + approach / 343, 0.74, 1.26), now, 0.028)
    fade(a.filter.frequency, (16400 / (1 + d / 118)) * (z > 0 ? 0.73 : 1), now)
  }

  update(
    dt: number,
    pos: Vector3,
    yaw: number,
    speed: number,
    storm: number,
    rider: boolean,
    flying: boolean,
    beam: 'ice' | 'fire' | null,
    paused: boolean,
    pitch = 0,
    wingPhase?: number,
  ) {
    const m = this.mixer
    if (!m) return
    const now = m.ctx.currentTime
    if (this.paused !== paused) {
      this.paused = paused
      fade(m.effects.gain, paused ? 0 : 1, now, 0.031)
      this.previous = null
    }
    if (paused || document.hidden || m.ctx.state !== 'running') return
    const turn = Math.sin(yaw - this.yaw) / Math.max(dt, 0.005)
    this.yaw = yaw
    this.speed = speed
    this.ear.x = pos.x
    this.ear.y = pos.y
    this.ear.z = pos.z
    for (const v of m.voices.values()) if (v) this.spatialize(v, now)

    const headwind = Math.cos(yaw)
    const rush = clamp((Math.abs(speed) + headwind * 11) / 110)
    const gust = 1 + 0.18 * Math.sin(now * 1.3) + 0.14 * Math.sin(now * 2.61)
    const air = (0.17 + (flying ? 0.1 : 0) + 0.7 * rush + 0.39 * storm) * gust
    m.gust.change(now, air * 0.56, 195 + 270 * air)
    m.sand.change(now, air * 0.132, 1010 + rush * 890 + 167 * gust)
    m.howl.change(now, air * 0.42, 332 + 34 * gust + 120 * rush)
    const wave = (0.5 + 0.5 * Math.sin(now * 1.08 + 0.43 * Math.cos(now * 0.63))) ** 2
    const shore = smooth(74, 3, pos.y) * Math.max(smooth(780, 1090, pos.x), smooth(1150, 1440, pos.z))
    m.surf.change(now, shore * (0.11 + 0.34 * wave), 670 + 1540 * wave, 0.18)
    const [x, z, y] = sites.yanardag
    const fires = smooth(153, 27, Math.hypot(pos.x - x, pos.y - y, pos.z - z))
    m.embers.change(now, fires * (0.51 + Math.sin(now * 22.6) * 0.11), 217)
    if (fires > 0.1 && now >= this.nextSpark && !beam) {
      this.nextSpark = now + 0.31 + 0.23 * this.random()
      this.emit('crack', { x: x + this.random() * 33, y, z }, fires)
    }
    // Room intensity rises in the rockier west, and fades over open water.
    fade(m.room.gain, 0.09 + 0.21 * smooth(900, -930, pos.x), now, 0.48)

    const old = this.phase
    this.phase = wingPhase ?? old + dt * (3.91 - 1.11 * smooth(44, 96, speed) + 0.66 * Math.max(0, pitch))
    if (flying && Math.floor((old - 2.43) / tau) !== Math.floor((this.phase - 2.43) / tau)) {
      const stroke = (1 - 0.88 * smooth(44, 96, speed)) * (1 + headwind * 0.22)
      this.emit('wing', undefined, stroke, 0.1 * this.random())
    }
    this.strain += (Math.abs(turn) - this.strain) * (1 - Math.exp(-dt * 8))
    if (rider && this.strain > 0.45 && now >= this.nextCreak) {
      this.nextCreak = now + 0.49 + 0.21 * this.random()
      this.emit('reins', undefined, clamp(this.strain * 0.8), -Math.sign(turn) * 0.5)
    }

    const fire = beam === 'fire',
      ice = beam === 'ice'
    const flutter = 1 + Math.sin(now * 17.1) * 0.11 + Math.sin(now * 39.41) * 0.09
    m.flame.change(now, fire ? 0.89 * flutter : 0, 275 * flutter, 0.029)
    m.frost.change(now, ice ? 0.53 * flutter : 0, 3600 * flutter, 0.035)
    m.breath.change(now, beam ? 0.29 : 0, fire ? 960 : 1800, 0.034)
    if (beam && beam !== this.previous) {
      this.emit(beam)
      this.nextCrack = now + 0.13
    }
    if (beam && now > this.nextCrack) {
      this.nextCrack = now + 0.156 + this.random() * 0.09
      this.emit(ice ? 'shard' : 'crack', undefined, 0.79 + 0.2 * this.random(), 0.32 * this.random())
    }
    this.previous = beam
  }
}
