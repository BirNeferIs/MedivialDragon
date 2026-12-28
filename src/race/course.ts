import { CatmullRomCurve3, Vector3 } from 'three/webgpu'
import { clamp } from '../land'

// From the shallow water west of Shah Dili to the foot of the Maiden Tower.
// Distances and the rivals' speed curves use metres, independent of frame rate.
const course = [
  [1562, 632],
  [1365, 644],
  [1321, 832],
  [1160, 947],
  [969, 1004],
  [803, 1140],
  [541, 1062],
  [399, 880],
  [191, 903],
  [16, 766],
  [-125, 623],
  [-213, 459],
  [-366, 407],
  [-453, 467],
].map(([x, z]) => new Vector3(x, 11, z))
export const start = course[0]
const spline = new CatmullRomCurve3(course)
const segments = 32
spline.arcLengthDivisions = segments * (course.length - 1)
const lengths = spline.getLengths()
export const routeLength = lengths[lengths.length - 1]
export const gates = course.slice(1).map((pos, i) => {
  const t = (i + 1) / (course.length - 1)
  const direction = spline.getTangent(t)
  const side = new Vector3(-direction.z, 0, direction.x)
  return { pos, direction, side, metres: lengths[(i + 1) * segments] }
})
export const width = 53
export const altitudeLimit = 53
const startDir = course[1].clone().sub(start).normalize()
export const startYaw = Math.atan2(-startDir.x, -startDir.z)
export type Racer = { pos: Vector3; yaw: number; bank: number; speed: number; distance: number }
const speeds = [45, 57, 68]
const lanes = [-29, 27, -8]
export const chronometer = (time: number) => {
  const ticks = Math.round(100 * Math.max(time, 0))
  return (
    Math.floor(ticks / 6000) +
    ':' +
    String(Math.floor(ticks / 100) % 60).padStart(2, '0') +
    '.' +
    String(ticks % 100).padStart(2, '0')
  )
}

const local = new Vector3(),
  cross = new Vector3(),
  tangent = new Vector3(),
  next = new Vector3(),
  lateral = new Vector3()
export function rivalPose(r: Racer, time: number, i: number) {
  const speed = speeds[i]
  const t = Math.max(time, 0)
  const launch = t - (1 - Math.exp(-t * 1.67)) * 0.599
  const wave = t * 0.37 + 2 * i
  const distance = [31, 38, 62][i] + speed * launch + 9 * (Math.sin(wave) - Math.sin(2 * i))
  const u = clamp(distance / routeLength)
  spline.getPointAt(u, r.pos)
  spline.getTangentAt(u, tangent)
  spline.getTangentAt(Math.min(1, u + 0.014), next)
  lateral.set(-tangent.z, 0, tangent.x)
  r.pos.addScaledVector(lateral, lanes[i] + Math.sin(wave) * 3)
  r.pos.y = 10 + 2.7 * i + 2.7 * Math.sin(time * 0.88 + i * 2.5)
  r.yaw = Math.atan2(-tangent.x, -tangent.z)
  const delta = Math.atan2(-next.x, -next.z) - r.yaw
  const steering = Math.atan2(Math.sin(delta), Math.cos(delta))
  r.bank = clamp(steering, -0.61, 0.61) * clamp(launch)
  r.speed = distance >= routeLength ? 0 : (speed + 3.33 * Math.cos(wave)) * (1 - Math.exp(-t * 1.67))
  r.distance = Math.min(distance, routeLength)
  if (distance > routeLength) {
    const climb = Math.min(120, distance - routeLength)
    r.pos.y += climb * 0.91
    r.pos.addScaledVector(tangent, climb * 0.22)
  }
}

export class CaspianRace {
  active = false
  time = 0
  passed = 0
  place = 4
  best = 0
  record = false
  flash = 0
  distance = 0
  private previous = start.clone()
  readonly rivals = speeds.map(() => ({ pos: new Vector3(), yaw: 0, bank: 0, speed: 0, distance: 0 }))
  get gate() {
    return gates[this.passed]
  }
  get finished() {
    return this.passed === gates.length
  }
  get racing() {
    return this.active && !this.finished && this.time >= 0
  }
  begin(best = 0) {
    this.active = true
    this.time = -3
    this.passed = this.distance = this.flash = 0
    this.best = Number.isFinite(best) && best > 0 ? best : 0
    this.place = 4
    this.record = false
    this.previous.copy(start)
    for (let i = 0; i < this.rivals.length; i++) rivalPose(this.rivals[i], this.time, i)
  }
  end() {
    this.active = false
  }
  step(dt: number, position: Vector3) {
    if (!this.active || this.finished) return
    const countdown = this.time < 0 ? Math.ceil(-this.time) : 0
    this.time += dt
    this.flash = Math.max(0, this.flash - dt)
    for (let i = 0; i < this.rivals.length; i++) rivalPose(this.rivals[i], this.time, i)
    if (countdown > 0) {
      if (this.time >= 0) {
        this.time = 0
        return 'go'
      }
      if (Math.ceil(-this.time) < countdown) return 'count'
      return
    }
    const { pos, direction, side, metres } = this.gate
    const before = local.subVectors(this.previous, pos).dot(direction)
    const after = local.subVectors(position, pos).dot(direction)
    let progress = false
    // Continuous segment/plane intersection still works at the fastest tailwind
    // and low refresh rates. A missed gate can be taken on the return flight.
    if (before !== after && before * after <= 0) {
      const t = before / (before - after)
      cross.lerpVectors(this.previous, position, t)
      progress =
        Math.abs(local.subVectors(cross, pos).dot(side)) <= width && cross.y >= 0 && cross.y <= altitudeLimit
      if (progress && this.passed === gates.length - 1) {
        this.time -= dt * (1 - t)
        for (let i = 0; i < this.rivals.length; i++) rivalPose(this.rivals[i], this.time, i)
      }
    }
    const prev = this.passed === 0 ? 0 : gates[this.passed - 1].metres
    this.distance = progress ? metres : clamp(metres - position.distanceTo(pos), prev, metres - 0.001)
    this.place = 1
    for (const r of this.rivals)
      if (r.distance > this.distance || (this.distance === routeLength && r.distance >= routeLength))
        this.place++
    this.previous.copy(position)
    if (!progress) return
    this.passed++
    this.flash = 0.65
    if (!this.finished) return 'gate'
    this.record = !this.best || this.time < this.best
    if (this.record) this.best = this.time
    return 'finish'
  }
}
