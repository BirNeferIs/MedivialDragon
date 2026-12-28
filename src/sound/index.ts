import BakeWorker from './bake.worker.ts?worker&inline'
import type { Vector3 } from 'three/webgpu'
import type { Cue, GameAudio, Mix } from '../audio-api'
import type { Breath, FireSource } from '../effects-api'
import { clamp, coastline, landscape, smooth } from '../land'
import { defaults } from '../settings'
import {
  Listener,
  crossesPhase,
  fireLevel,
  nearbyFire,
  peakCurve,
  soundSpeed,
  surfLevel,
  type Point,
} from './acoustics'
import { noise, synthesize, toBuffer, type Effect } from './foley'

type Channel = 'dragon' | 'breath' | 'wind' | 'music' | 'ui'
type Acoustic = {
  pos: Point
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
  membrane: 'dragon',
  splash: 'dragon',
  land: 'dragon',
  step: 'dragon',
  sandStep: 'dragon',
  hit: 'dragon',
  ice: 'breath',
  fire: 'breath',
  steam: 'breath',
  shard: 'breath',
  crack: 'breath',
  shock: 'breath',
  impact: 'breath',
  oil: 'wind',
  launch: 'wind',
  smash: 'wind',
  collapse: 'wind',
}
const gain: Record<Effect, number> = {
  start: 0.49,
  click: 0.34,
  quest: 0.57,
  roar: 0.81,
  arrow: 0.9,
  reins: 0.45,
  wing: 0.65,
  membrane: 0.36,
  splash: 0.62,
  land: 0.89,
  step: 0.224,
  sandStep: 0.245,
  hit: 0.8,
  ice: 0.66,
  fire: 0.78,
  steam: 0.75,
  shard: 0.19,
  crack: 0.18,
  shock: 1.02,
  impact: 0.59,
  oil: 1.35,
  launch: 1.05,
  smash: 1.1,
  collapse: 1.4,
}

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
  private readonly stereo?: StereoPannerNode
  private active = false
  constructor(
    ctx: AudioContext,
    white: AudioBuffer,
    bus: AudioNode,
    pitch: number,
    pan: number | null,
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
    source.connect(this.filter).connect(this.level)
    if (pan === null) this.level.connect(bus)
    else {
      this.stereo = ctx.createStereoPanner()
      this.stereo.pan.value = pan
      this.level.connect(this.stereo).connect(bus)
    }
    source.start(0, white.duration * Math.random())
  }
  change(at: number, level: number, hz: number, ease = 0.075, pan?: number) {
    if (!this.active && level === 0) return
    this.active = level > 0
    if (this.stereo && pan !== undefined) fade(this.stereo.pan, clamp(pan, -1, 1), at, ease)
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
  readonly wake: Air
  readonly hearth: PannerNode
  readonly embers: Air
  readonly flame: Air
  readonly throat: Air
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
    const peaks = ctx.createWaveShaper()
    peaks.curve = peakCurve()
    this.master.connect(ceiling).connect(peaks).connect(ctx.destination)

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
    this.wake = new Air(ctx, white, this.buses.wind, 1.03, -0.25, 'bandpass', 0.92)
    this.hearth = ctx.createPanner()
    this.hearth.rolloffFactor = 0 // fireLevel handles the range of lamps, buildings and oil wells
    this.hearth.connect(this.buses.wind)
    this.embers = new Air(ctx, white, this.hearth, 0.81, null, 'bandpass', 0.76)
    this.flame = new Air(ctx, white, this.buses.breath, 0.73, -0.16, 'lowpass', 0.75)
    this.throat = new Air(ctx, white, this.buses.breath, 0.95, 0.04, 'bandpass', 2.42)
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
  private readonly ear = new Listener()
  private ground = landscape
  private fires: readonly FireSource[] = []
  private jet: Breath | null = null
  private map = 0
  private bank = 0
  private clearance = Infinity
  private companion?: Vector3
  private iceAt?: (x: number, z: number) => boolean
  private yaw = 0
  private phase = 0.42
  private wingLean = 0
  private paused = false
  private strain = 0
  private nextCrack = 0
  private nextCreak = 0
  private nextSpark = 0
  private nextImpact = 0
  private contact = false
  private duck = 0
  private previous: 'fire' | 'ice' | null = null
  private readonly last: Partial<Record<Effect, number>> = {}
  private readonly random = noise(732)

  environment(
    ground: typeof landscape,
    fires: readonly FireSource[],
    beam: Breath | null,
    mapT: number,
    bank: number,
    clearance: number,
    companion?: Vector3,
    iceAt?: (x: number, z: number) => boolean,
  ) {
    this.ground = ground
    this.fires = fires
    this.jet = beam
    this.map = clamp(mapT)
    this.bank = bank
    this.clearance = clearance
    this.companion = companion
    this.iceAt = iceAt
  }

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
    const model = mix.binaural ? 'HRTF' : 'equalpower'
    m.hearth.panningModel = model
    for (const v of m.voices.values()) if (v) v.pan.panningModel = model
  }

  play(cue: Cue, at?: Vector3) {
    if (cue === 'land') {
      const { x, y, z } = this.ear.pos
      if (y < 5 && this.ground(x, z) < 0) {
        if (!this.iceAt?.(x, z)) return this.emit('splash')
        this.emit('shard', undefined, 1.8)
      }
    }
    this.emit(cue, at)
  }

  private emit(effect: Effect, at?: Point, level = 1, pan = 0) {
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
    const bus = at && effect === 'crack' ? 'wind' : channel[effect]
    vol.connect(m.buses[bus])
    let acoustic: Acoustic | undefined
    let delay = 0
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
      this.spatialize(acoustic, now, true)
      delay = Math.min(0.8, this.ear.distance / soundSpeed)
      voice.connect(filter).connect(spatial).connect(vol)
    } else if (pan) {
      const stereo = ctx.createStereoPanner()
      stereo.pan.value = pan
      voice.connect(stereo).connect(vol)
    } else voice.connect(vol)
    if (effect === 'collapse' || effect === 'oil' || effect === 'shock') {
      const strength = at ? smooth(275, 26, this.ear.distance) : 1
      this.duck = Math.max(this.duck, strength * 0.48)
    }
    m.voices.set(voice, acoustic)
    voice.onended = () => {
      m.voices.delete(voice)
      voice.disconnect()
      vol.disconnect()
      acoustic?.pan.disconnect()
      acoustic?.filter.disconnect()
    }
    voice.start(now + delay)
  }

  private spatialize(a: Acoustic, now: number, start = false) {
    const ear = this.ear
    ear.locate(a.pos)
    const rate = a.pitch * ear.doppler
    const cutoff = (16400 / (1 + ear.distance / 118)) * (ear.z > 0 ? 0.73 : 1)
    if (start) {
      // Start at the right timbre. A ramp from the default 350 Hz cutoff
      // would swallow the first milliseconds of a nearby fracture.
      a.pan.positionX.value = ear.x
      a.pan.positionY.value = ear.y
      a.pan.positionZ.value = ear.z
      a.source.playbackRate.value = rate
      a.filter.frequency.value = cutoff
    } else {
      fade(a.pan.positionX, ear.x, now, 0.012)
      fade(a.pan.positionY, ear.y, now, 0.012)
      fade(a.pan.positionZ, ear.z, now, 0.012)
      fade(a.source.playbackRate, rate, now, 0.028)
      fade(a.filter.frequency, cutoff, now)
    }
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
      if (paused) this.exhale(m, now, null)
    }
    if (paused || document.hidden || m.ctx.state !== 'running') return
    const turn = dt > 0 ? Math.sin(yaw - this.yaw) / Math.max(dt, 0.005) : 0
    this.yaw = yaw
    this.ear.face(pos, dt, yaw, pitch, this.bank * (rider ? 0.17 : 0.115))
    for (const v of m.voices.values()) if (v) this.spatialize(v, now)
    if (dt === 0) {
      this.phase = wingPhase ?? this.phase
      return
    }

    const map = smooth(0, 1, this.map)
    this.duck *= Math.exp(-dt * 2.8)
    this.strain += (Math.abs(turn) - this.strain) * (1 - Math.exp(-dt * 8))
    fade(m.effects.gain, 1 - 0.73 * map, now, 0.078)
    this.wind(m, now, speed, storm, flying, map, !!beam)
    this.fireside(m, now, map)
    this.exhale(m, now, beam)

    const old = this.phase
    const glide = smooth(44, 96, speed)
    this.phase = wingPhase ?? old + dt * (3.91 - 1.11 * glide + 0.66 * Math.max(0, pitch))
    if ((flying || this.companion) && !map) {
      const load = 1 + Math.cos(yaw) * 0.15 + Math.max(0, pitch) * 0.23 + storm * 0.11
      const stroke = (1 - 0.89 * glide) * load
      if (crossesPhase(old, this.phase, 2.43)) {
        this.wingLean = clamp(this.bank * 0.6 + this.random() * 0.12, -0.46, 0.46)
        this.emit('wing', this.companion, stroke, this.wingLean)
      }
      if (crossesPhase(old, this.phase, 3.49))
        this.emit('membrane', this.companion, stroke * (rider ? 1.19 : 1), -this.wingLean * 1.84)
    }
    if (rider && !this.companion && !map && this.strain > 0.45 && now >= this.nextCreak) {
      this.nextCreak = now + 0.49 + 0.21 * this.random()
      this.emit('reins', undefined, clamp(this.strain * 0.8), -Math.sign(turn) * 0.5)
    }
  }

  private wind(
    m: Mixer,
    now: number,
    speed: number,
    storm: number,
    flying: boolean,
    map: number,
    firing: boolean,
  ) {
    const pos = this.ear.pos
    const height = smooth(48, 1830, pos.y)
    const ground = this.ground(pos.x, pos.z)
    const clearance = Number.isFinite(this.clearance) ? this.clearance : pos.y - Math.max(0, ground)
    const skim = smooth(18, 3, clearance)
    const water = ground < 0 && pos.y - clearance < 0.6 && !this.iceAt?.(pos.x, pos.z)
    const cross = Math.sin(this.yaw)
    const head = Math.cos(this.yaw)
    // Match the north wind in Flight. A tailwind pushes up ground speed but
    // reduces the air rushing past the rider at the same speed.
    const khazri = (70 + 29 * storm) / 3.6
    const rush = clamp(Math.hypot(speed + head * khazri, cross * khazri) / 120)
    const gust = 1 + 0.16 * Math.sin(now * 1.3) + 0.11 * Math.sin(now * 2.61 + 2 * cross)
    const flow = 0.09 + (flying ? 0.08 : 0) + 0.76 * rush + 0.37 * storm + 0.14 * height
    // The noise broadens while climbing through the clouds and settles at the atlas.
    const sweep = Math.sin(Math.PI * map)
    const air = ((1 - map) * flow + 0.32 * map + 0.53 * sweep) * gust
    const shelter = !flying ? smooth(0.08, 2.73, ground - pos.y) * (1 - map) : 0
    const breeze = (1 - 0.92 * shelter) * air * (1 - this.duck) * (firing ? 0.71 : 1)
    const pan = (cross * (0.26 + 0.34 * storm) - this.bank * 0.56) * (1 - map)
    m.gust.change(now, breeze * 0.57, 178 + 279 * air, 0.08, pan * 0.5 - 0.2)
    m.sand.change(now, breeze * 0.132, 965 + 1080 * rush + 1120 * sweep, 0.07, pan * 0.61 + 0.26)
    m.howl.change(now, breeze * 0.44, 289 + 37 * gust + 123 * rush + 170 * height + 244 * map, 0.14, pan)
    const wave = (0.5 + 0.5 * Math.sin(now * 1.08 + 0.43 * Math.cos(now * 0.63))) ** 2
    const surf = surfLevel(pos, ground) * (1 - map)
    let beach = 0
    if (surf > 0) {
      // Compare the actual coastline on each side of the listener.
      const left = coastline(pos.x - 26 * head, pos.z + 26 * cross)
      const right = coastline(pos.x + 26 * head, pos.z - 26 * cross)
      beach = clamp((left - right) / 68, -0.72, 0.72)
    }
    const spring = shelter * (0.215 + 0.022 * Math.sin(now * 6.14) + 0.019 * Math.sin(now * 12.67))
    m.surf.change(
      now,
      surf * (0.15 + 0.33 * wave) + spring,
      670 + 1540 * wave + 1420 * shelter,
      0.18,
      beach + 0.12 * cross * shelter,
    )
    const wake = flying ? (1 - map) * skim * smooth(28, 109, Math.abs(speed)) : 0
    m.wake.change(
      now,
      wake * (water ? 0.24 : 0.18) * gust + spring * 0.47,
      water ? 2870 + 680 * wave : 880 + 950 * rush,
      0.055,
      -pan,
    )
    const wall = smooth(0.3, 8, pos.y - clearance - Math.max(0, ground))
    const reflection = water ? 0.025 : 0.11 + 0.14 * skim + 0.12 * wall
    fade(m.room.gain, 0.045 + 0.31 * shelter + reflection * (1 - height) * (1 - map), now, 0.28)
  }

  private fireside(m: Mixer, now: number, map: number) {
    const ear = this.ear
    const source = map < 1 && nearbyFire(ear.pos, this.fires)
    if (!source) {
      m.embers.change(now, 0, 190)
      return
    }
    ear.locate(source.pos)
    const heat = fireLevel(ear.distance, source.height) * (1 - map)
    const flutter = 1 + Math.sin(now * 22.6) * 0.16 + Math.sin(now * 9.72) * 0.12
    fade(m.hearth.positionX, ear.x, now, 0.038)
    fade(m.hearth.positionY, ear.y, now, 0.038)
    fade(m.hearth.positionZ, ear.z, now, 0.038)
    m.embers.change(now, heat * 0.66 * flutter, (214 + 139 * heat) * flutter)
    if (heat > 0.06 && now >= this.nextSpark) {
      this.nextSpark = now + (0.38 + 0.22 * this.random()) / (0.41 + heat)
      this.emit('crack', source.pos, heat * 1.31)
    }
  }

  private exhale(m: Mixer, now: number, beam: 'fire' | 'ice' | null) {
    const fire = beam === 'fire',
      ice = beam === 'ice'
    const jet = beam && this.jet
    const power = jet?.power ? 1.19 : 1
    let pan = 0
    if (jet) {
      this.ear.locate(jet.from)
      pan = clamp(this.ear.x / Math.max(5, this.ear.distance), -0.58, 0.58)
    }
    const flutter =
      1 + Math.sin(now * 16.1) * 0.118 + Math.sin(now * 29.5) * 0.063 + Math.sin(now * 6.2) * 0.047
    const level = power * flutter
    m.throat.change(now, fire ? level * 1.39 : 0, 96 * flutter, 0.034, pan * 0.36)
    m.flame.change(now, fire ? 0.89 * level : 0, 297 * flutter, 0.029, pan - 0.09)
    m.frost.change(now, ice ? 0.53 * level : 0, 3600 * flutter, 0.035, pan - 0.11)
    m.breath.change(now, beam ? 0.29 * level : 0, fire ? 960 : 1800, 0.034, pan + 0.13)
    if (beam && beam !== this.previous) {
      this.emit(beam, undefined, power, pan)
      this.nextCrack = now + 0.13
    }
    if (beam && now > this.nextCrack) {
      this.nextCrack = now + 0.184 + this.random() * 0.081
      this.emit(ice ? 'shard' : 'crack', undefined, 0.63 + 0.17 * this.random(), pan + 0.28 * this.random())
    }
    // Keep the throat at the player. A separate world-space voice at the
    // impact continues ringing at the struck surface as the aim moves on.
    if (jet?.hit && (!this.contact || beam !== this.previous || now >= this.nextImpact)) {
      const p = jet.to
      const water = p.y < 0.6 && this.ground(p.x, p.z) < 0
      const effect = ice ? 'shard' : water ? 'steam' : 'impact'
      this.emit(effect, p, power * (ice ? 2.2 : 0.86))
      this.nextImpact = now + (effect === 'steam' ? 0.95 : 0.29) + this.random() * 0.075
    }
    this.contact = !!jet?.hit
    this.previous = beam
  }
}
