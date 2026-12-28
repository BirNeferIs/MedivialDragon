import { Euler, MathUtils, Quaternion, Vector3 } from 'three/webgpu'
import type { Joint, Pose, Support } from './rig'
import { vec } from './sculpt'

const hz = 120
const step = 1 / hz
const history = 80
const { clamp, damp, smoothstep } = MathUtils

// A planted or skimming tail bends over the slope, even as the keel banks.
// Estimate the next three contacts rather than pinning individual links to
// the ground. This keeps the chain length constant and softens sudden ledges.
class TailContact {
  private readonly point = vec()
  private readonly world = new Quaternion()
  private readonly inverse = new Quaternion()
  constructor(
    private readonly keel: Joint,
    private readonly floor: Support,
  ) {}
  start(rest: Vector3) {
    this.keel.updateWorldMatrix(true, false)
    this.world.setFromRotationMatrix(this.keel.matrixWorld)
    this.inverse.copy(this.world).invert()
    this.point.copy(rest).applyMatrix4(this.keel.matrixWorld)
  }
  follow(tangent: Vector3, step: number, i: number) {
    const p = this.point
    tangent.applyQuaternion(this.world)
    const reach = Math.hypot(tangent.x, tangent.z)
    if (reach > 0.0001) {
      const x = tangent.x / reach,
        z = tangent.z / reach
      const skin = 0.16 + 0.63 * Math.exp(-i * 0.15)
      let slope = -8
      for (let j = 0; j < 3; j++) {
        const ahead = Math.min(24 - i, j === 0 ? 1 : j === 1 ? 3 : 6) * step
        const h = this.floor(p.x + x * ahead, p.z + z * ahead, p.y)
        slope = Math.max(slope, (h + skin + 0.03 - p.y) / ahead)
      }
      const pitch = Math.atan(Math.min(3.1, slope))
      if (pitch > Math.asin(clamp(tangent.y, -1, 1)))
        tangent.set(x * Math.cos(pitch), Math.sin(pitch), z * Math.cos(pitch))
    }
    tangent.applyQuaternion(this.inverse)
  }
  advance(delta: Vector3, distance: number) {
    this.point.addScaledVector(delta.applyQuaternion(this.world), distance)
  }
}

/**
 * Position Verlet in keel space. Each guide is the accumulated rest length
 * along a desired tangent. The first anchor is fixed, the other end is an IK
 * effector. Backward and forward passes preserve intervertebral spacing.
 */
class Chain {
  readonly points: Vector3[]
  private readonly prev: Vector3[]
  private readonly guide: Vector3[]
  private readonly axes: Vector3[]
  private readonly length: number[]
  private readonly elevation: number[]
  private readonly drag: number
  private readonly spring: number
  private readonly bendLimit: number
  private readonly bendCos: number
  private readonly root = vec()
  private readonly delta = vec()
  private readonly orientation = new Quaternion()
  private readonly next = new Quaternion()
  private readonly tip = vec()
  private readonly direction: number

  constructor(
    private readonly joints: Joint[],
    end: Vector3,
    cervical: boolean,
  ) {
    const rest = [...joints.map(b => b.rest), end]
    this.root.copy(rest[0])
    this.points = rest.map(p => p.clone())
    this.prev = rest.map(p => p.clone())
    this.guide = rest.map(p => p.clone())
    this.axes = joints.map((j, i) => vec().subVectors(rest[i + 1], j.rest))
    this.length = this.axes.map(a => a.length())
    this.elevation = this.axes.map(a => Math.asin(a.normalize().y))
    this.direction = cervical ? -1 : 1
    this.drag = Math.exp(-step * (cervical ? 48 : 28))
    this.spring = ((cervical ? 35 : 22) * step) ** 2
    this.bendLimit = cervical ? 0.48 : 0.38
    this.bendCos = Math.cos(this.bendLimit * 0.5)
  }

  target(i: number, yaw: number, pitch: number) {
    const elevation = this.elevation[i] + pitch
    const reach = this.direction * Math.cos(elevation)
    this.delta.set(Math.sin(yaw) * reach, Math.sin(elevation), Math.cos(yaw) * reach)
    this.guide[i + 1].copy(this.guide[i]).addScaledVector(this.delta, this.length[i])
  }

  private project(fixed: number, free: number, index: number) {
    const anchor = this.points[fixed]
    this.delta.subVectors(this.points[free], anchor)
    if (this.delta.lengthSq() < 1e-9) this.delta.subVectors(this.guide[free], this.guide[fixed])
    this.points[free].copy(anchor).addScaledVector(this.delta, this.length[index] / this.delta.length())
  }

  solve(reset: boolean) {
    const end = this.joints.length
    for (let i = 1; i <= end; i++) {
      const p = this.points[i]
      const old = this.prev[i]
      if (reset) {
        p.copy(this.guide[i])
        old.copy(p)
        continue
      }
      this.delta.subVectors(p, old)
      old.copy(p)
      p.addScaledVector(this.delta, this.drag).lerp(this.guide[i], this.spring)
    }
    // Drive the skull more firmly than the trailing tail. The much softer
    // tail target lets the tip carry momentum through a reversal.
    this.tip.copy(this.points[end]).lerp(this.guide[end], this.direction < 0 ? 0.12 : 0.007)
    for (let pass = 0; pass < (reset ? 1 : 3); pass++) {
      this.points[end].copy(this.tip)
      for (let i = end - 1; i >= 0; i--) this.project(i + 1, i, i)
      this.points[0].copy(this.root)
      this.orientation.identity()
      for (let i = 0; i < end; i++) {
        this.project(i, i + 1, i)
        // Limit flex between adjacent vertebrae. A fast cursor reversal or
        // snap strike must not fold the distal links back through the skin.
        this.next.setFromUnitVectors(this.axes[i], this.delta.normalize())
        if (Math.abs(this.orientation.dot(this.next)) < this.bendCos) {
          this.orientation.rotateTowards(this.next, this.bendLimit)
          this.delta.copy(this.axes[i]).applyQuaternion(this.orientation)
          this.points[i + 1].copy(this.points[i]).addScaledVector(this.delta, this.length[i])
        } else this.orientation.copy(this.next)
        if (reset) this.prev[i + 1].copy(this.points[i + 1])
      }
    }
  }

  pose(alpha: number, contact?: TailContact) {
    // Interpolate the fixed-rate solve for both 30 Hz and high refresh displays.
    // Only set rotations. Never stretch the reference bones or their skin.
    this.orientation.identity()
    contact?.start(this.root)
    for (let i = 0; i < this.joints.length; i++) {
      this.delta.subVectors(this.prev[i + 1], this.prev[i])
      this.tip.subVectors(this.points[i + 1], this.points[i])
      this.delta.lerp(this.tip, alpha).normalize()
      contact?.follow(this.delta, this.length[i], i)
      this.next.setFromUnitVectors(this.axes[i], this.delta)
      if (contact) {
        if (Math.abs(this.orientation.dot(this.next)) < this.bendCos) {
          this.next
            .copy(this.orientation)
            .rotateTowards(this.orientationTarget.setFromUnitVectors(this.axes[i], this.delta), this.bendLimit)
          this.delta.copy(this.axes[i]).applyQuaternion(this.next)
        }
        contact.advance(this.delta, this.length[i])
      }
      this.joints[i].quaternion.copy(this.orientation).invert().multiply(this.next)
      this.orientation.copy(this.next)
    }
    return this.orientation
  }
  private readonly orientationTarget = new Quaternion()
}

export class Spine {
  private readonly neck: Chain
  private readonly tail: Chain
  private readonly gaze = new Euler(0, 0, 0, 'YXZ')
  private readonly orientation = new Quaternion()
  private readonly commands = Array.from({ length: history }, () => vec())
  private readonly drive = vec()
  private cursor = 0
  private carried = 0
  private roll = 0
  private readonly tailContact?: TailContact

  constructor(
    private readonly head: Joint,
    neck: Joint[],
    tail: Joint[],
    tip: Vector3,
    keel: Joint,
    support?: Support,
  ) {
    this.neck = new Chain(neck, head.rest, true)
    this.tail = new Chain(tail, tip, false)
    if (support) this.tailContact = new TailContact(keel, support)
  }

  /** A moving spine centre line for the two sliding cheek ropes. */
  get path() {
    return this.neck.points
  }
  get steer() {
    return this.drive.x
  }

  update(p: Pose, inhale: number) {
    const { time, phase, bank, turnRate, speed, ground, pitch, strength, breath, attack, aim, reset } = p
    const aimX = clamp(aim?.x ?? 0, -1, 1)
    const aimY = clamp(aim?.y ?? -0.095, -1, 1)
    const rest = (1 - smoothstep(Math.abs(speed), 4, 34)) * (1 - breath) * (1 - Math.abs(aimX))
    const glance = Math.sin(time * 0.677) * (0.5 + 0.5 * Math.cos(time * 1.31 - 1.83)) ** 3 * rest
    const turn = clamp(turnRate * 0.48 + bank * 0.74, -1, 1)
    const yaw = clamp(
      (0.66 * turn + 0.87 * glance + 0.09 * Math.sin(time * 1.62)) * (1 - breath) -
        Math.atan(aimX * (0.78 + 0.34 * breath)),
      -1.14,
      1.14,
    )
    const raise = clamp(
      0.08 +
        0.15 * ground +
        0.06 * inhale -
        0.34 * pitch +
        0.43 * aimY -
        0.25 * breath +
        0.063 * Math.sin(time * 1.85),
      -0.62,
      0.52,
    )
    const rate = reset ? 1 : 1 - Math.exp(-p.dt * 19)
    this.drive.x += (yaw - this.drive.x) * rate
    this.drive.y += (raise - this.drive.y) * rate
    this.drive.z += (turn - this.drive.z) * rate
    this.roll = reset ? -bank * 0.48 : damp(this.roll, -bank * 0.48 + 0.061 * glance, 9, p.dt)
    if (reset) {
      for (const v of this.commands) v.copy(this.drive)
      this.carried = step
    } else this.carried += Math.min(0.1, p.dt)

    const strike = Math.sin(attack * Math.PI * 2) * Math.sin(attack * Math.PI)
    while (this.carried + 1e-10 >= step) {
      this.carried = Math.max(0, this.carried - step)
      this.cursor = (this.cursor + 1) % history
      this.commands[this.cursor].copy(this.drive)
      const now = time - this.carried
      for (let i = 0; i < 8; i++) {
        const f = (i + 0.5) / 8
        // Shoulders respond after the poll, while the base stays aligned
        // with the saddle. The upper neck straightens during a breath attack.
        const signal = this.delayed(0.2 * (1 - f))
        const steer = signal.x * (1.23 * smoothstep(f, 0, 1) - 0.137)
        const sway = (1 - breath) * 0.102 * Math.sin(1.82 * now - f * 5.31)
        const rise = 0.12 + 0.21 * ground + 0.061 * inhale
        const vertical =
          rise * Math.cos(f * Math.PI) + signal.y * f + 0.112 * strength * Math.sin(phase - 1.48 * f)
        this.neck.target(i, steer + sway, vertical)
      }
      this.neck.solve(reset)
      for (let i = 0; i < 24; i++) {
        const f = (i + 0.5) / 24
        const signal = this.delayed(0.2 + 0.35 * f)
        const pulse = 1.42 * now + 0.28 * phase - 6.68 * f
        const sway = (0.155 + 0.268 * f) * (1 - 0.27 * ground) * Math.sin(pulse)
        const yaw =
          sway - (0.135 + 0.72 * f) * signal.z - 0.208 * f * signal.x + strike * 1.09 * Math.sin(3.25 * f)
        const settle = -0.395 * Math.sin(Math.PI * 1.4 * f) * ground
        const settlePitch = settle + 0.32 * pitch * (1 - ground) + 0.066 * Math.sin(phase - 5 * f) * strength
        this.tail.target(i, yaw, settlePitch + 0.068 * Math.cos(0.84 * pulse))
      }
      this.tail.solve(reset)
    }
    const alpha = this.carried / step
    const cervical = this.neck.pose(alpha)
    this.tail.pose(alpha, ground > 0 || (p.clearance ?? 20) < 13 ? this.tailContact : undefined)
    this.gaze.set(this.drive.y, this.drive.x, this.roll)
    this.orientation.setFromEuler(this.gaze)
    this.head.quaternion.copy(cervical).invert().multiply(this.orientation)
  }

  private delayed(seconds: number) {
    return this.commands[(this.cursor + history - Math.round(seconds * hz)) % history]
  }
}
