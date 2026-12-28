import type { Flight } from '../flight'
import { clamp, random, saltDistance, smooth } from '../land'
import type { Sprites } from './sprites'

function parcel() {
  return {
    age: 2,
    life: 0,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vz: 0,
    spin: 0,
    diameter: 0,
    lift: 0,
    weight: 0,
    salt: false,
  }
}

/** The two tip vortices lift different amounts of sand on a banked pass.
 * Spray and wave crests are handled independently by the water renderer. */
export class Downwash {
  private readonly puffs = Array.from({ length: 128 }, parcel)
  private readonly particles = random(60407)
  private cursor = 0
  private fraction = 0
  reset() {
    this.fraction = 0
    for (const p of this.puffs) p.life = 0
  }
  step(
    dt: number,
    f: Flight,
    phase: number,
    wind: number,
    daylight: number,
    quality: number,
    flying: boolean,
    smoke: Pick<Sprites, 'push'>,
  ) {
    const { pos, yaw, bank, collision } = f
    const rng = this.particles
    const rush = smooth(10, 85, Math.abs(f.speed))
    const downstroke = Math.max(0, -Math.cos(phase - 0.63))
    const force = clamp(0.85 * downstroke + 0.12 + 0.78 * rush + 0.23 * smooth(0, 23, -f.rise))
    const clearance = pos.y - collision.land.floor(pos.x, pos.z)
    if (flying && !f.grounded && !f.foot && clearance < 23 && dt > 0) {
      const cos = Math.cos(yaw),
        sin = Math.sin(yaw)
      const rate = (8 + quality * 4 + 14 * rush) * force
      this.fraction += dt * rate
      while (this.fraction >= 1) {
        this.fraction -= 1
        const behind = 1.6 + (f.speed * this.fraction) / Math.max(rate, 0.01)
        for (let side = -1; side <= 1; side += 2) {
          const wing = side * (4.3 + rng() * 4.4)
          const x = pos.x + cos * wing + sin * behind,
            z = pos.z - sin * wing + cos * behind
          const y = collision.land.ground(x, z)
          if (y < 0.04 || collision.at(x, z, pos.y) > y + 1) continue
          const height = pos.y + Math.sin(bank) * wing - y
          const strength = force * (1 - smooth(3, 15, height))
          if (strength < 0.055 || height < -0.75) continue
          const salt = saltDistance(x, z) < 19
          const p = this.puffs[this.cursor++ % this.puffs.length]
          p.age = 0
          p.life = 0.7 + rng() * 0.7 + strength * 0.31
          p.x = x
          p.y = y
          p.z = z
          const v = side * (4 + rng() * 8) * strength
          const slip = f.speed * 0.069
          p.vx = cos * v - sin * slip
          p.vz = -sin * v - cos * slip
          p.spin = side * (0.8 + rng() * 0.45)
          p.diameter = (3.7 + rng() * 3.5) * (0.73 + strength * 0.36)
          p.lift = (0.8 + rng() * 1.3) * strength
          p.weight = strength * (0.33 + rng() * 0.41)
          p.salt = salt
        }
      }
    }
    const light = 0.17 + 0.83 * daylight
    for (const p of this.puffs) {
      if (p.age >= p.life) continue
      p.age += dt
      const a = clamp(p.age / p.life)
      const drag = (1 - Math.exp(-1.6 * p.age)) * 0.625
      const x = p.x + p.vx * drag
      const z = p.z + p.vz * drag + (2.3 + wind * 8.7) * p.age * a
      const y = Math.max(p.y, collision.land.ground(x, z)) + 0.14 + p.lift * a * (2.5 - a)
      const size = p.diameter * (0.21 + 1.24 * Math.sqrt(a))
      const alpha = p.weight * smooth(0, 0.13, a) * (1 - a) ** 1.63
      const r = (p.salt ? 0.91 : 0.71) * light,
        g = (p.salt ? 0.76 : 0.48) * light,
        b = (p.salt ? 0.69 : 0.24) * light
      smoke.push(x, y, z, size * 1.42, size * 0.62, p.spin * a, r, g, b, alpha)
      if (quality > 0 && a < 0.64) {
        const height = p.lift * 7 * a * (0.68 - a)
        const scale = 0.09 + 0.041 * p.diameter
        const grains = quality > 2 ? 4 : 2
        for (let k = 0; k < grains; k++) {
          const offset = Math.sin((p.spin + k) * 7)
          smoke.push(
            x + offset * size * 0.44,
            p.y + 0.16 + height * (1 + offset * 0.52),
            z + size * 0.31 * Math.cos(k * 3 + p.spin),
            scale,
            scale * 1.38,
            p.spin * (5 * a + k),
            r * 0.68,
            g * 0.68,
            b * 0.68,
            alpha * 1.42,
          )
        }
      }
    }
  }
}
