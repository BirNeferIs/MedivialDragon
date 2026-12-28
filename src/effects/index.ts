import * as T from 'three/webgpu'
import { Jet } from './beam'
import { Patches } from './patches'
import { Fragments, Sprites } from './sprites'
import type { FX, Breath, Burst, Surface, FireSource } from '../effects-api'
import { random } from '../land'

const seconds: Record<Burst, number> = {
  dust: 1.8,
  shock: 2.85,
  oil: 4.6,
  steam: 9,
  spark: 0.64,
  flame: 1.1,
  frost: 1.5,
  smash: 2.24,
}
const smokeCount: Record<Burst, number> = {
  dust: 8,
  shock: 22,
  oil: 26,
  steam: 42,
  spark: 0,
  flame: 6,
  frost: 8,
  smash: 18,
}
const flecks: Record<Burst, number> = {
  dust: 23,
  shock: 100,
  oil: 95,
  steam: 0,
  spark: 15,
  flame: 24,
  frost: 25,
  smash: 55,
}
type Event = { at: T.Vector3; kind: Burst; age: number; seed: number; scale: number }
const TAU = 2 * Math.PI
const rand = random(814039)
const seeds = Float32Array.from({ length: 2048 }, rand)
const scratch = new T.Vector3()

export class Effects implements FX {
  readonly root = new T.Group()
  private readonly jet = new Jet()
  private readonly smoke = new Sprites('smoke', 1400)
  private readonly flame = new Sprites('flame', 1300)
  private readonly embers = new Sprites('spark', 2304)
  private readonly bits = new Fragments()
  private readonly lamps: T.PointLight[] = []
  private readonly surfaces: Patches
  private readonly bursts: Event[] = []
  private readonly nearest: FireSource[] = []
  private readonly warm: T.Group[] = []
  private lamp = 0
  private seed = 0

  constructor(ground: (x: number, z: number) => number, clustered: boolean) {
    this.root.name = 'Abşeron · elements'
    this.surfaces = new Patches(ground, this.root)
    this.root.add(this.smoke.object, this.flame.object, this.embers.object, this.bits.mesh, this.jet.mesh)
    // Keep the material layout constant even when a chain of wells ignites.
    for (let i = 0; i < (clustered ? 24 : 3); i++) {
      const lamp = new T.PointLight(0xff8b33, 0, 35, 2)
      this.root.add(lamp)
      this.lamps.push(lamp)
    }
  }

  reset() {
    this.bursts.length = 0
  }
  prewarm(scene: T.Scene) {
    if (!this.root.parent) scene.add(this.root)
    if (this.warm.length) return
    for (const kind of ['glass', 'ice', 'ash', 'frozen'] as const) {
      const patch = this.patch(kind, new T.Vector3(0, 0, 0), 5)
      patch.position.y = -500
      patch.traverse(m => (m.frustumCulled = false))
      this.warm.push(patch)
    }
    for (const obj of [
      this.smoke.object,
      this.embers.object,
      this.flame.object,
      this.bits.mesh,
      this.jet.mesh,
    ]) {
      obj.visible = true
      if (obj instanceof T.InstancedMesh || obj instanceof T.Sprite) obj.count = 1
    }
  }
  patch(kind: Surface, at: T.Vector3, radius: number) {
    return this.surfaces.patch(kind, at, radius)
  }
  removePatch(p: T.Group) {
    this.surfaces.remove(p)
  }
  burst(kind: Burst, at: T.Vector3, scale = 1) {
    // Bound the queue during continuous breath, favouring longer-lived major events.
    if (scale <= 0) return
    if (this.bursts.length >= 42) {
      const i = this.bursts.findIndex(e => seconds[e.kind] <= 1.8)
      this.bursts.splice(i < 0 ? 0 : i, 1)
    }
    this.seed = (this.seed + 277) & 1023
    this.bursts.push({ at: at.clone(), kind, scale, age: 0, seed: this.seed })
  }

  private light(pos: T.Vector3, h: number, color: number, intensity: number, dist: number) {
    if (this.lamp >= this.lamps.length) return
    const p = this.lamps[this.lamp++]
    p.position.copy(pos)
    p.position.y += h
    p.color.setHex(color)
    p.intensity = intensity
    p.distance = dist
  }

  private burn(f: FireSource, t: number, detail: number) {
    const { x, y, z } = f.pos,
      h = f.height
    const phase = x * 0.33 + z * 0.23
    const flicker = 0.93 + 0.095 * Math.sin(phase + 13 * t) + 0.12 * Math.sin(7 * t - phase)
    const column = h * flicker
    this.light(f.pos, h * 0.29, 0xff802f, h * h * 2.25 * flicker, 12 + h * 2.1)
    // Several intertwined tongues narrow, bend and disperse on their way up.
    const n = detail === 0 ? 7 : detail === 1 ? 16 : 28
    const bulb = h > 15 ? 0.3 : 0.43
    for (let i = 0; i < n; i++) {
      const a = 2.4 * i + phase + t * 1.8
      const u = (i * 0.618 + t * (0.68 + 0.06 * (i % 5))) % 1
      const r = h * bulb * (0.62 - 0.28 * u) * seeds[i]
      const w = h * bulb * (1.33 - 0.58 * u)
      const px = x + Math.cos(a + u * 2.4) * r
      const pz = z + Math.sin(a) * r + u * u * h * 0.23
      const py = y + column * (u * 0.89 + 0.08)
      this.flame.push(
        px,
        py,
        pz,
        w,
        w * 1.73,
        0.31 * Math.sin(a * 2),
        3.36 - u * 1.93,
        0.83 * (1 - u) ** 3 + 0.041,
        0.014 + 0.18 * (1 - u) ** 6,
        1 - u ** 3,
      )
      if (detail > 0 && i % 2 === 0) {
        const s = (0.012 + 0.018 * seeds[61 + i]) * h
        this.embers.push(
          x + Math.sin(a) * h * 0.39,
          y + (u * 1.53 + 0.08) * column,
          z + Math.cos(a) * h * 0.39 + u * u * h * 0.41,
          s,
          s * 2.63,
          0.3 * Math.sin(a),
          4,
          1.35,
          0.12,
          1 - u * u,
        )
      }
    }
    this.embers.push(x, y + h * 0.35, z, h * 1.2, h * 1.86, 0, 1.23, 0.15, 0.008, 0.41)
    const count = detail === 0 ? 4 : detail === 1 ? 8 : 13
    const dark = h > 15
    for (let i = 0; i < count; i++) {
      const q = (i * 0.618 + t * (0.17 + 0.02 * (i % 3))) % 1
      const a = phase + i * 2.41 + t * 0.5
      const d = (0.11 + 0.15 * q) * h
      const s = h * (0.45 + q * 1.24)
      const c = 0.021 + q * 0.08
      this.smoke.push(
        x + Math.cos(a) * d,
        y + h * (0.55 + q * 2.74),
        z + Math.sin(a) * d + h * (0.12 + q * q * 1.85),
        s,
        s * 1.14,
        a,
        dark ? c : 0.31,
        dark ? c * 0.85 : 0.24,
        dark ? c * 0.69 : 0.19,
        (1 - q ** 1.85) * (dark ? 0.96 : 0.53),
      )
    }
  }

  private burstParticles(e: Event, detail: number) {
    const { kind, seed, at, age, scale } = e
    const { x, y, z } = at
    const t = age / seconds[kind]
    const hot = kind === 'oil' || kind === 'flame' || kind === 'spark'
    const cold = kind === 'steam' || kind === 'frost' || kind === 'shock'
    const major = kind === 'shock' || kind === 'oil'
    const breakage = kind === 'shock' || kind === 'smash'
    if ((hot || cold) && kind !== 'steam' && kind !== 'spark' && t < 0.35) {
      const fall = (1 - t / 0.35) ** 3
      const flash = scale * (major ? 36 : 9)
      this.embers.push(x, y + 1, z, flash, flash, 0.2, hot ? 4 : 0.7, hot ? 0.68 : 2.35, hot ? 0.08 : 4.3, fall)
      if (major) {
        this.light(at, 4, hot ? 0xff5b13 : 0x4eebff, 5600 * fall * scale, 75)
        this.embers.push(
          x,
          y + 1,
          z,
          flash * 2.8,
          flash * 0.19,
          0,
          hot ? 3 : 0.3,
          hot ? 1.1 : 2,
          hot ? 0.16 : 4,
          fall,
        )
      }
    }

    const count = Math.ceil(smokeCount[kind] * detail)
    for (let i = 0; i < count; i++) {
      const j = seed + i * 4
      const a = seeds[j] * TAU,
        w = seeds[j + 1],
        b = seeds[j + 2]
      const st = t * (1 + seeds[j + 3] * 0.42)
      if (st >= 1) continue
      const spread =
        kind === 'steam'
          ? 24
          : kind === 'oil'
            ? 15
            : kind === 'shock'
              ? 29
              : kind === 'dust'
                ? 11
                : kind === 'smash'
                  ? 9
                  : 5.5
      const d = scale * spread * (0.23 + 0.77 * w) * (1 - (1 - st) ** 4)
      const lift =
        kind === 'steam'
          ? st * 14 + b * 12
          : kind === 'oil'
            ? st * 43 + b * 10
            : kind === 'dust'
              ? 1 + st * 3
              : st * 8 + 2
      const px = x + Math.cos(a) * d
      const py = y + scale * lift * (0.5 + w)
      const pz = z + Math.sin(a) * d + scale * st * st * spread * 0.91
      const s = scale * (0.23 + 0.92 * st) * spread * (0.75 + b)
      if (kind === 'oil' && st < 0.31) {
        this.flame.push(px, py, pz, s, s * 1.65, a, 3.3, 0.3 + 2.3 * b, 0.22, 1 - st / 0.31)
      }
      const ash = kind === 'oil' ? 0.06 : kind === 'dust' ? 0.58 : 0.37
      const alpha = (1 - st ** 1.36) * (kind === 'dust' ? 0.44 : 0.98)
      this.smoke.push(
        px,
        py,
        pz,
        s,
        s,
        a + st,
        cold ? 0.76 : ash,
        cold ? 0.91 : ash * 0.7,
        cold ? 1.25 : ash * 0.43,
        alpha,
      )
    }
    if (kind === 'shock') {
      const r = scale * (1 - (1 - t) ** 7) * 34
      if (t < 0.42)
        for (let i = 0; i < 52; i++) {
          const a = (i * TAU) / 52
          const px = x + Math.sin(a) * r,
            pz = z + Math.cos(a) * r
          const s = scale * (4 + t * 11)
          this.embers.push(px, y + 1, pz, s * 1.8, s, a, 0.25, 1.25, 3.42, 1 - t / 0.42)
        }
    }
    const n = Math.ceil(flecks[kind] * detail)
    for (let i = 0; i < n; i++) {
      const j = seed + i * 5
      const a = seeds[j] * TAU,
        w = seeds[j + 1],
        b = seeds[j + 2],
        q = seeds[j + 3]
      const st = t * (1 + q * 0.92)
      if (st >= 1) continue
      const r = scale * (major ? 26 : kind === 'smash' ? 12 : kind === 'dust' ? 8 : 5.5)
      const d = r * (0.2 + 0.8 * w) * (1 - (1 - st) ** 2)
      const px = x + Math.cos(a) * d,
        pz = z + Math.sin(a) * d + 0.25 * st * st * r
      const py = y + 0.21 + r * (kind === 'dust' ? 0.19 : 1.5) * st * (b * 1.89 + 0.38 - st * 2.1)
      if (py < y - 0.1) continue
      const s = r * (0.011 + 0.026 * q) * (1 - st * st)
      if (breakage || kind === 'frost') {
        const c = seeds[j + 4]
        const dark = kind === 'smash' || (kind === 'shock' && i % 3 === 0)
        this.bits.push(
          px,
          py,
          pz,
          s * (dark ? 1.3 : 0.56),
          s * (dark ? 1.43 : 2.32),
          age * 6.7 + i,
          a,
          age * 3 + q,
          dark ? 0.19 * c : 0.34 + c * 0.33,
          dark ? 0.14 * c : 0.77,
          dark ? 0.08 * c : 1.45,
        )
      } else if (kind === 'dust') {
        this.smoke.push(px, py, pz, s, s * 1.5, a, 0.8, 0.6, 0.34, 0.79)
      } else {
        this.embers.push(px, py, pz, Math.max(0.1, s), s * 3.71, a, 3.86, 1.83 * (1 - st) + 0.13, 0.12, 1 - st)
      }
    }
  }
  update(dt: number, time: number, eye: T.Vector3, beam: Breath | null, fires: FireSource[], quality: number) {
    if (this.warm.length) {
      for (const p of this.warm) this.removePatch(p)
      this.warm.length = 0
    }
    this.lamp = 0
    this.jet.mesh.visible = false
    if (beam) {
      this.jet.update(beam, time, this.embers, this.smoke, this.bits, quality)
      const color = beam.ice || beam.power ? 0x43bfff : 0xff7226
      this.light(beam.from, 0, color, beam.power ? 92 : 48, 13)
      this.light(beam.to, 2, color, beam.power ? 850 : 520, 41)
      if (this.lamps.length > 3)
        for (let i = 1; i <= 3; i++) {
          scratch.lerpVectors(beam.from, beam.to, i * 0.25)
          this.light(scratch, 0, color, 270, 34)
        }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const e = this.bursts[i]
      e.age += dt
      if (e.age >= seconds[e.kind]) {
        this.bursts.splice(i, 1)
        continue
      }
      const dist = e.at.distanceToSquared(eye)
      if (dist < 1450 ** 2) this.burstParticles(e, dist > 520 ** 2 ? 0.31 : quality === 0 ? 0.54 : 1)
    }
    this.nearest.length = 0
    for (const f of fires)
      if (f.height > 0 && f.pos.distanceToSquared(eye) < (f.height > 10 ? 6800 : 1050) ** 2)
        this.nearest.push(f)
    this.nearest.sort((a, b) => a.pos.distanceToSquared(eye) - b.pos.distanceToSquared(eye))
    for (const source of this.nearest) {
      const dist = source.pos.distanceToSquared(eye)
      const detail = dist > 550 ** 2 ? 0 : quality === 0 || dist > 200 ** 2 ? 1 : 2
      this.burn(source, time, detail)
    }
    for (let i = this.lamp; i < this.lamps.length; i++) this.lamps[i].intensity = 0
    this.smoke.flush()
    this.embers.flush()
    this.flame.flush()
    this.bits.flush()
  }
}
