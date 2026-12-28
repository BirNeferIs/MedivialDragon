import * as T from 'three/webgpu'
import { Sprites } from '../effects/sprites'
import { dayAt, type Collision, type Flight } from '../flight'
import { coastline, fleet, noise, random, saltDistance, smooth, type Heightfield } from '../land'
import type { Actor } from '../life'
import type { CaspianRace } from '../race/course'
import { Foam } from './wake-foam'
import { seaLevel } from './waves'

const samples = 64
const drops = 640
const sample = () => ({ x: 0, z: 0, dx: 0, dz: 0, time: -Infinity, along: 0, speed: 0, pressure: 0, bank: 0 })

/** The ribbon follows the actual path, including bends. Sample at fixed
 * simulation times so high refresh rates do not shorten the wake. */
class Trail {
  private readonly path = Array.from({ length: samples }, sample)
  private cursor = 0
  private next = 0
  private until = -Infinity
  private readonly interval: number
  private readonly lifetime: number
  private readonly lead: number
  readonly head = sample()
  spray = 0

  constructor(readonly ship: boolean) {
    this.interval = ship ? 0.206 : 0.025
    this.lifetime = this.interval * (samples - 1)
    this.lead = ship ? 14.1 : 5.1
  }

  reset(pos: T.Vector3, time: number, dx: number, dz: number) {
    for (const p of this.path) p.time = -Infinity
    Object.assign(this.head, { x: pos.x, z: pos.z, time, dx, dz, along: 0, speed: 0, pressure: 0, bank: 0 })
    this.spray = 0
    this.until = -Infinity
    this.next = time + this.interval
  }

  record(pos: T.Vector3, dx: number, dz: number, time: number, speed: number, pressure: number, bank: number) {
    const prev = this.head
    const along = prev.along + speed * (time - prev.time)
    if (pressure > 0.001) this.until = time + this.lifetime
    while (this.next <= time) {
      const p = this.path[this.cursor]
      this.cursor = (this.cursor + 1) % samples
      const a = (this.next - prev.time) / (time - prev.time)
      p.time = this.next
      p.x = prev.x + a * (pos.x - prev.x)
      p.z = prev.z + a * (pos.z - prev.z)
      p.dx = prev.dx + a * (dx - prev.dx)
      p.dz = prev.dz + a * (dz - prev.dz)
      // The very first moving interval has no previous velocity estimate.
      p.pressure = prev.speed ? prev.pressure + a * (pressure - prev.pressure) : pressure
      p.speed = prev.speed ? prev.speed + a * (speed - prev.speed) : speed
      p.along = prev.along + a * (along - prev.along)
      p.bank = prev.bank + a * (bank - prev.bank)
      this.next += this.interval
    }
    prev.x = pos.x
    prev.z = pos.z
    prev.dx = dx
    prev.dz = dz
    prev.time = time
    prev.speed = speed
    prev.along = along
    prev.pressure = pressure
    prev.bank = bank
  }

  draw(foam: Foam, collision: Collision, time: number, fade: number) {
    if (time >= this.until || fade <= 0) return
    let connect = false
    for (let i = 0; i <= samples; i++) {
      const p = i === 0 ? this.head : this.path[(this.cursor + samples - i) % samples]
      const age = time - p.time
      if (age > this.lifetime + 1e-7) break
      // Do not draw the exact same row as both a live and a saved sample.
      if (i && age < 1e-7) continue
      if (p.pressure <= 0.001) {
        connect = false
        continue
      }
      const d = p.speed * age
      const width = this.ship
        ? 0.31 + 0.59 * Math.sqrt(d) + d * 0.088 + age * 0.095
        : 2.7 + d * 0.088 + 2.6 * Math.sqrt(age) + age * 0.86
      const half = this.ship
        ? Math.min(width * 0.92, 0.51 + d * 0.074 + 0.11 * Math.sqrt(d))
        : Math.min(4.4, 1.06 + d * 0.108 + 0.36 * Math.sqrt(age))
      const life = smooth(1, 0.07, age / this.lifetime)
      const crest = smooth(0, this.ship ? 1.45 : 2.45, d)
      const x = p.x + p.dx * this.lead
      const z = p.z + p.dz * this.lead
      // Keep the larger eddies anchored in the water as the narrow lip advances.
      const drift = noise(x * 0.164, z * 0.164 - time * 0.095)
      foam.row(
        collision,
        connect,
        x,
        z,
        p.dx,
        p.dz,
        width + 0.12 * drift * crest,
        half * (1 + 0.17 * drift),
        p.along,
        fade * p.pressure * life * crest * (0.95 + 0.13 * drift),
        p.bank * 0.32,
      )
      connect = true
    }
  }
}

// These are small ballistic jets, independent of the wake once airborne.
// Their flashes share the existing instanced spark atlas with the fire FX.
class Spray {
  readonly batch = new Sprites('spark', drops)
  private readonly random = random(7109)
  private readonly pool = Array.from({ length: drops }, () => ({
    time: -Infinity,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    size: 0,
    phase: 0,
    alpha: 0,
  }))
  private cursor = 0

  emit(foam: Foam, t: Trail, dt: number, energy: number, quality: number, collision: Collision) {
    const p = t.head
    const ship = t.ship
    const rate = (ship ? 49 + 22 * quality : 112 + 86 * quality) * energy
    const rand = this.random
    t.spray += rate * dt
    while (t.spray >= 1) {
      const age = --t.spray / rate
      const side = rand() < 0.5 ? -1 : 1
      const lateral = side * (ship ? 1.02 + 1.84 * rand() : 3.3 + 2.45 * rand())
      const lead = (ship ? 13.97 - Math.abs(lateral) * 1.86 : 4.7 - 5.9 * rand()) - p.speed * age
      const x = p.x + p.dx * lead + p.dz * lateral
      const z = p.z + p.dz * lead - p.dx * lateral
      const depth = -collision.surface(x, z)
      if (depth < 0.2 || collision.iceAt(x, z)) continue
      const drop = this.pool[this.cursor]
      this.cursor = (this.cursor + 1) % drops
      const thrust = side * (ship ? 1.18 + rand() * 2.08 : 3.14 + rand() * 7.5)
      const drag = p.speed * (ship ? -0.32 : 0.1 + 0.08 * rand())
      drop.time = p.time - age
      drop.x = x
      drop.y = foam.surface(x, z, depth) + 0.067
      drop.z = z
      drop.vx = p.dx * drag + p.dz * thrust
      drop.vz = p.dz * drag - p.dx * thrust
      drop.vy = (ship ? 3.86 : 6.8) * (0.42 + rand() * 0.61) * (0.48 + 0.52 * p.pressure)
      drop.size = 0.071 + 0.177 * rand()
      drop.alpha = 0.51 + 0.45 * p.pressure
      drop.phase = rand() * Math.PI * 2
    }
  }

  draw(time: number, collision: Collision, day: number, eye: T.Vector3) {
    for (const p of this.pool) {
      const a = time - p.time
      if (a < 0) p.time = -Infinity
      if (a < 0 || a > 1.56) continue
      if ((eye.x - p.x) ** 2 + eye.y ** 2 + (eye.z - p.z) ** 2 > 198 ** 2) continue
      const y = p.y + (p.vy - 4.905 * a) * a
      const x = p.x + p.vx * a,
        z = p.z + p.vz * a
      if (y < seaLevel || collision.iceAt(x, z)) continue
      const glint = Math.max(0, Math.sin(p.phase + a * 14)) ** 5
      const light = (0.095 + day * 0.905) * (0.83 + glint * 1.57)
      // Project the ballistic velocity on the view tangent plane. A drop
      // turns outward at its apex and points back at the water as it falls.
      const dx = eye.x - x,
        dy = eye.y - y,
        dz = eye.z - z
      const span = Math.max(0.001, Math.sqrt(dx * dx + dz * dz))
      const across = (p.vx * dz - p.vz * dx) / span
      const radial = (p.vx * dx + p.vz * dz) / span
      const up = ((p.vy - 9.81 * a) * span - radial * dy) / Math.sqrt(span * span + dy * dy)
      const stretch = 1 + 0.093 * Math.sqrt(across * across + up * up)
      this.batch.push(
        x,
        y,
        z,
        p.size,
        p.size * stretch,
        -Math.atan2(across, up),
        0.78 * light,
        0.94 * light,
        light,
        p.alpha * smooth(0, 0.15, y - seaLevel),
      )
    }
    this.batch.flush()
  }
}

export class Wakes {
  readonly root = new T.Group()
  private readonly foam: Foam
  private readonly spray = new Spray()
  private readonly tracks = new WeakMap<T.Vector3, Trail>()

  constructor(land: Heightfield) {
    this.root.name = 'Xəzər · izlər'
    this.foam = new Foam(land, (fleet.length + 4) * (samples + 1))
    this.spray.batch.object.name = 'Xəzər · damcılar'
    this.root.add(this.foam.mesh, this.spray.batch.object)
    this.root.visible = false
  }

  update(
    dt: number,
    time: number,
    flight: Flight,
    actors: Actor[],
    race: CaspianRace,
    quality: number,
    eye: T.Vector3,
    day = dayAt(time),
  ) {
    const collision = flight.collision
    this.foam.begin(time, quality, eye)
    const track = (pos: T.Vector3, yaw: number, ship: boolean, speed = 0, bank = 0) => {
      let t = this.tracks.get(pos)
      if (!t) {
        t = new Trail(ship)
        this.tracks.set(pos, t)
      }
      // The hull points along local +Z. The drakes face -Z.
      const sign = ship || speed < 0 ? 1 : -1
      const dx = sign * Math.sin(yaw),
        dz = sign * Math.cos(yaw)
      const distance = Math.hypot(pos.x - t.head.x, pos.z - t.head.z)
      const range = ship ? 345 + quality * 98 : 231 + quality * 44
      const view = pos.distanceTo(eye)
      if (Math.abs(time - dt - t.head.time) > 0.001 || dt > 0.25 || distance > Math.max(1, dt * 160)) {
        t.reset(pos, time, dx, dz)
        return
      }
      if (dt > 0) {
        const velocity = distance / dt
        const airspeed = Math.min(Math.abs(speed), velocity)
        const pressure = ship
          ? smooth(0.45, 4.8, velocity)
          : smooth(20.5, 2.5, pos.y - seaLevel) *
            smooth(4, 29, airspeed) *
            (0.58 + 0.42 * smooth(18, 82, airspeed))
        const { x, z } = pos
        const open =
          pressure > 0.001 &&
          collision.surface(x, z) < seaLevel - 0.13 &&
          !collision.iceAt(x, z) &&
          saltDistance(x, z) > 0 &&
          coastline(x, z) < 48
        t.record(pos, dx, dz, time, velocity, open ? pressure : 0, bank)
        if (open && view < 180) {
          this.spray.emit(this.foam, t, dt, pressure * smooth(180, 80, view), quality, collision)
        }
      }
      t.draw(this.foam, collision, time, smooth(range, range * 0.67, view))
    }
    if (!flight.foot) track(flight.pos, flight.yaw, false, flight.speed, flight.bank)
    if (race.racing) for (const r of race.rivals) track(r.pos, r.yaw, false, r.speed, r.bank)
    for (const a of actors)
      if (a.kind === 'ship' && !a.dead && !a.frozen) track(a.root.position, a.root.rotation.y, true)
    this.foam.flush()
    this.spray.draw(time, collision, day, eye)
    this.root.visible = this.foam.mesh.visible || this.spray.batch.object.visible
  }
}
