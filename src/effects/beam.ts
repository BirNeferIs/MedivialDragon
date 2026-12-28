import * as T from 'three/webgpu'
import type { Breath } from '../effects-api'
import { clamp, random } from '../land'
import type { Sprites, Fragments } from './sprites'
import { FireVolume } from './volume'
import { jetRadius, jetSpan, pulse, sparkCount } from './flow'

const rng = random(70591)
const seeds = Float32Array.from({ length: 2048 }, rng)
const TAU = 2 * Math.PI

/** A ray-integrated volume and a sparse halo of entrained fragments. */
export class Jet {
  private readonly volume = new FireVolume()
  readonly mesh = this.volume.mesh()
  private readonly from = new T.Vector3()
  private readonly to = new T.Vector3()
  private readonly forward = new T.Vector3()
  private readonly lateral = new T.Vector3()
  private readonly up = new T.Vector3()
  private readonly bend = new T.Vector3()
  private readonly scratch = new T.Vector3()
  private readonly point = new T.Vector3()
  private readonly matrix = new T.Matrix4()
  private span = 0
  private age = 1
  private ice = false
  private power = false
  private hit = false
  private emitted = 0
  private next = 0
  private readonly exhaust = Array.from({ length: 36 }, () => ({
    origin: new T.Vector3(),
    velocity: new T.Vector3(),
    age: 0,
    duration: 0,
    width: 0,
    angle: 0,
    ice: false,
  }))

  reset() {
    this.mesh.visible = false
    this.age = 1
    this.bend.setScalar(0)
    this.emitted = this.next = 0
    for (const puff of this.exhaust) puff.duration = 0
  }

  place(u: number, out: T.Vector3) {
    return out.lerpVectors(this.from, this.to, u).addScaledVector(this.bend, 4 * u * (1 - u))
  }

  // The jet itself must track the player's aim. Shed carbon and condensation
  // keep their world positions when the player turns, changes form or stops.
  private shed(dt: number, quality: number) {
    this.emitted += Math.min(dt, 0.1) * (7 + 4 * quality)
    while (this.emitted >= 1) {
      this.emitted--
      const j = this.next * 6
      const puff = this.exhaust[this.next]
      this.next = (this.next + 1) % this.exhaust.length
      const u = 0.58 + 0.39 * seeds[j]
      const r = jetRadius(this.span, u)
      const a = seeds[j + 1] * TAU
      puff.age = 0
      puff.duration = (0.82 + 0.69 * seeds[j + 2]) * (this.ice ? 0.72 : 1)
      puff.angle = a
      puff.width = r * (0.88 + seeds[j + 3])
      puff.ice = this.ice
      this.place(u, puff.origin)
        .addScaledVector(this.lateral, Math.sin(a) * r * 0.78)
        .addScaledVector(this.up, Math.cos(a) * r * 0.58)
      puff.origin.y += r * 0.37
      puff.velocity.copy(this.forward).multiplyScalar(r * (0.46 + 0.5 * seeds[j + 4]))
      puff.velocity.y = Math.max(0.19 * r, puff.velocity.y) + r * (0.34 + 0.4 * seeds[j + 5])
    }
  }

  private cool(dt: number, wind: number, vapour: Sprites, sparks: Sprites) {
    for (const puff of this.exhaust) {
      if (puff.age >= puff.duration) continue
      puff.age += dt
      const { age, angle, width, ice } = puff
      const life = age / puff.duration
      if (life >= 1) continue
      const force = (1 - Math.exp(-age * 1.62)) * 0.617
      this.point.copy(puff.origin).addScaledVector(puff.velocity, force)
      const { x, y, z } = this.point
      const drift = age * age * (2.5 + 4 * wind)
      const buoyancy = age * age * (ice ? 1.2 : 3.7)
      const s = width * (0.62 + life * 1.28)
      const fade = clamp(life * 6) * (1 - life) ** 1.48
      vapour.push(
        x,
        y + buoyancy,
        z + drift,
        s * 1.21,
        s,
        angle + life,
        ice ? 0.54 : 0.032,
        ice ? 0.77 : 0.025,
        ice ? 0.97 : 0.021,
        fade * 0.84,
      )
      if (!ice) {
        const px = x + Math.sin(angle) * width * life,
          py = y + width * 0.27 - 4.905 * age * age
        if (py > puff.origin.y)
          sparks.push(px, py, z + drift, 0.11, 0.29, angle + age * 5, 4, 0.87, 0.062, fade)
      }
    }
  }

  private orient(dt: number, wind: number) {
    const distance = this.from.distanceTo(this.to)
    if (distance < 0.01) return false
    this.span = jetSpan(distance, this.power)
    const extent = Math.max(3.2, jetRadius(this.span, 1))
    const delta = this.scratch.copy(this.forward)
    this.forward.subVectors(this.to, this.from).multiplyScalar(1 / distance)
    if (this.age >= 1 || this.lateral.lengthSq() === 0 || delta.dot(this.forward) < 0.15) {
      this.bend.setScalar(0)
      this.lateral.set(0, 1, 0)
    } else if (dt > 0) {
      // Gas near the middle keeps part of the previous aim's momentum.
      this.bend.addScaledVector(delta.sub(this.forward), distance * 0.065)
    }
    // Parallel transport avoids a sudden quarter-turn when aiming vertically.
    this.lateral.projectOnPlane(this.forward)
    if (this.lateral.lengthSq() < 0.001) this.lateral.set(1, 0, 0).projectOnPlane(this.forward)
    if (this.lateral.lengthSq() < 0.001) this.lateral.set(0, 0, 1).projectOnPlane(this.forward)
    this.lateral.normalize()
    this.up.crossVectors(this.forward, this.lateral).normalize()
    this.bend.lerp(
      this.scratch.set(0, 0.1, 0.067 + 0.096 * wind).multiplyScalar(this.span),
      1 - Math.exp(-dt * 11),
    )
    this.bend.projectOnPlane(this.forward).clampLength(0, this.span * 0.23)
    this.matrix.makeBasis(this.lateral, this.up, this.forward)
    this.mesh.quaternion.setFromRotationMatrix(this.matrix)
    this.mesh.position.copy(this.from)
    this.mesh.scale.set(extent, extent, distance)
    this.volume.nozzle.value = 0.42 / extent
    // A fixed length in metres keeps the hot throat short when the target
    // retreats to the far horizon and the camera looks down the jet axis.
    this.volume.ionLength.value = Math.min(0.183, 5.4 / distance) * (this.power ? 1.65 : 1)
    this.volume.width.value = this.span / extent
    this.volume.aspect.value = distance / extent
    this.volume.drift.value.set(this.bend.dot(this.lateral) / extent, this.bend.dot(this.up) / extent)
    return true
  }

  update(
    beam: Breath | null,
    dt: number,
    t: number,
    eye: T.Vector3,
    sparks: Sprites,
    vapour: Sprites,
    fragments: Fragments,
    quality: number,
    wind: number,
  ) {
    this.cool(dt, wind, vapour, sparks)
    if (beam) {
      this.from.copy(beam.from)
      this.to.copy(beam.to)
      this.ice = beam.ice
      this.power = beam.power
      this.hit = beam.hit ?? true
    } else {
      // Detached gas keeps travelling for a fraction of a second after release.
      this.age = clamp(this.age + dt / 0.225)
      if (this.age >= 1) {
        this.mesh.visible = false
        return
      }
    }
    if (!this.orient(dt, wind)) {
      this.reset()
      return
    }
    if (beam) {
      this.age = 0
      this.shed(dt, quality)
    }
    this.mesh.visible = true
    this.volume.update(t, quality)
    this.volume.release.value = this.age
    this.volume.ice.value = Number(this.ice)
    this.volume.power.value = Number(this.power)
    this.volume.impact.value = Number(this.hit)
    const ice = this.ice,
      power = this.power,
      to = this.to
    const remaining = 1 - this.age
    const view = this.scratch.subVectors(this.from, eye).normalize()
    const leftX = view.z,
      leftZ = -view.x
    const dot = this.forward.x * leftX + this.forward.z * leftZ
    const streak = Math.atan2(dot, this.forward.y - view.y * this.forward.dot(view))
    const count = sparkCount[quality]
    for (let i = 0; i < count; i++) {
      const j = i * 8
      const speed = (0.58 + 0.56 * seeds[j]) * (power ? 1.17 : 1)
      const u = (t * speed + seeds[j + 1]) % 1
      if (u < this.age) continue
      const r = jetRadius(this.span, u)
      const a = seeds[j + 2] * TAU + u * (2 + seeds[j + 3] * 5)
      const w = (0.62 + seeds[j + 4] * 0.74) * r
      this.place(u, this.point)
        .addScaledVector(this.lateral, Math.sin(a) * w)
        .addScaledVector(this.up, Math.cos(a) * w)
      const { x, y, z } = this.point
      const size = r * (0.022 + seeds[j + 5] * 0.063)
      const alpha = remaining * clamp((1 - u) * 7)
      if (i % 4 === 0) {
        // A cool, wind-drawn carbon or frost shroud. The interior light is
        // integrated by the volume itself, so this layer never hides the core.
        const f = (0.88 + seeds[j + 6]) * r
        const rise = r * u * u * 1.44
        const c = 0.014 + 0.052 * seeds[j + 5]
        vapour.push(
          x,
          y + rise * 0.75,
          z + rise * (0.49 + 0.44 * wind),
          f,
          f * 1.15,
          a,
          ice ? 0.57 : c,
          ice ? 0.81 : c * 0.77,
          ice ? 1.13 : c * 0.51,
          alpha * (0.17 + 0.96 * u * u),
        )
      } else if (ice && i % 3) {
        fragments.push(
          x,
          y,
          z,
          size * 0.54,
          size * (1.72 + seeds[j + 7] * 1.51),
          a,
          t * 5,
          i + t * 7,
          0.54,
          1.18,
          2.72,
        )
      } else {
        const s = size * 1.27
        sparks.push(
          x,
          y,
          z,
          s,
          s * (2.15 + seeds[j + 6] * 4),
          streak + seeds[j + 2] - 0.5,
          ice ? 0.63 : 5,
          ice ? 3 : 0.45 + seeds[j + 7] * 1.74,
          ice ? 6 : 0.057,
          alpha,
        )
      }
    }
    // An open-air exhalation should not produce an impact or floating debris.
    if (!this.hit) return
    const diameter = (0.83 + this.span * 0.79) * pulse(t, 0.61)
    sparks.push(
      to.x,
      to.y + 0.26,
      to.z,
      diameter * 2.4,
      diameter * 1.98,
      0,
      ice ? 0.23 : 2.3,
      ice ? 1.56 : 0.47,
      ice ? 3 : 0.033,
      0.79 * remaining,
    )
    for (let i = 0; i < Math.floor(count * 0.35); i++) {
      const j = i * 5 + 1450
      const a = seeds[j] * TAU
      const w = (t * (1.13 + seeds[j + 1] * 0.61) + seeds[j + 2]) % 1
      const d = diameter * w * (0.59 + 1.05 * seeds[j + 3])
      const x = to.x + Math.sin(a) * d,
        z = to.z + Math.cos(a) * d + w * w * diameter * wind * 0.16
      const y = to.y + diameter * (0.04 + (1.7 + 3.65 * seeds[j + 4]) * w * (1 - w))
      const s = diameter * (0.07 - 0.045 * w)
      const arc = Math.atan2(Math.sin(a) * leftX + Math.cos(a) * leftZ, 2.18 * (1 - 2 * w))
      sparks.push(
        x,
        y,
        z,
        s,
        s * 4.46,
        arc,
        ice ? 0.32 : 5,
        ice ? 2.5 : 0.64 + seeds[j + 1],
        ice ? 6 : 0.073,
        (1 - w * w) * remaining,
      )
      if (ice && i % 2 === 0 && w > this.age) {
        fragments.push(x, y, z, s * 0.87, s * 2.3, a + w * 8, a * 5, w * 7, 0.79, 1.6, 2.9)
      }
    }
  }
}
