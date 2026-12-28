import { Euler, MathUtils, Matrix4, Quaternion } from 'three/webgpu'
import type { Joint, Pose, Support } from './rig'
import { vec } from './sculpt'

const { clamp, damp, smoothstep } = MathUtils
const up = vec(0, 1, 0)

interface Limb {
  thigh: Joint
  shank: Joint
  ankle: Joint
  digits: Joint[]
  s: number
  fore: boolean
}

/** A bent two-link chain plus an ankle normal and three independent talons. */
class Paw {
  private readonly dir = vec()
  private readonly knee = vec()
  private readonly lower = vec()
  private readonly upperQ = new Quaternion()
  private readonly lowerQ = new Quaternion()
  private readonly padQ = new Quaternion()
  private readonly orientation = new Quaternion()
  private readonly toes = [0, 0, 0]
  private readonly curls = [0, 0, 0]
  private readonly tip = vec()
  private readonly pole = vec()
  private readonly a: number
  private readonly b: number
  private readonly first = vec()
  private readonly second = vec()
  private readonly target = vec()
  private x = 0
  private z = 0
  private lift = 0
  height = -2.5

  constructor(private readonly limb: Limb) {
    this.a = limb.shank.position.length()
    this.b = limb.ankle.position.length()
    this.first.copy(limb.shank.position).normalize()
    this.second.copy(limb.ankle.position).normalize()
  }

  sample(stride: Stride, distance: number, pace: number, swipe: number) {
    const { ankle, s, fore } = this.limb
    // Diagonal pairs trot together. During stance the pads move backwards
    // by the travelled distance to cancel the ground velocity of the keel.
    const phase = (distance / 3.24 + (s * (fore ? 1 : -1) > 0 ? 0 : 0.5)) % 1
    const swing = Math.max(0, (phase - 0.52) / 0.48)
    const extension = fore ? swipe : 0
    const step = phase <= 0.52 ? (phase - 0.26) * 3.24 : 0.8424 * Math.cos(Math.PI * swing)
    this.lift = 0.455 * pace * Math.sin(Math.PI * swing) ** 2 + 0.595 * extension
    this.x = ankle.rest.x + s * this.lift * 0.17
    this.z = ankle.rest.z + step * pace - 0.59 * extension
    const floor = stride.floor(this.x, this.z - 0.08)
    this.height = floor
    for (let i = -1; i <= 1; i++) {
      this.toes[i + 1] = stride.floor(this.x + s * i * 0.308, this.z - 0.853 + 0.097 * Math.abs(i))
    }
    const dx = clamp((this.toes[2] - this.toes[0]) / (0.616 * s), -0.57, 0.57)
    const dz = clamp((floor - this.toes[1]) / 0.773, -0.57, 0.57)
    this.padQ.setFromUnitVectors(up, this.dir.set(-dx, 1, -dz).normalize())
    this.target.set(this.x, floor + 0.307 * Math.hypot(1, dx, dz) + dz * 0.08 + this.lift, this.z)
    for (let i = -1; i <= 1; i++) {
      // Re-sample at the actual rotated claw rather than the flat footprint.
      // Each toe can then curl over a different stone or mortar seam.
      const reach = 0.853 - 0.097 * Math.abs(i)
      const end = this.tip
        .set(i * 0.308 * s, -0.307, -reach)
        .applyQuaternion(this.padQ)
        .add(this.target)
      this.curls[i + 1] = clamp((stride.floor(end.x, end.z) + this.lift - end.y) / (reach - 0.194), -0.43, 0.4)
    }
  }

  update({ ground, phase, speed, attack, pitch, clearance = 22 }: Pose, inverse: Quaternion, keel: Joint) {
    const { thigh, shank, ankle, digits, s, fore } = this.limb
    const streamline = smoothstep(Math.abs(speed), 23, 107)
    const stroke = Math.sin(phase + (fore ? 0.24 : 1.3) + s * 0.1)
    const skim = 1 - smoothstep(clearance, 2.8, 5.5)
    const tuck =
      (fore ? -0.83 - 0.41 * skim : -1.08 - 0.14 * skim) - 0.215 * streamline + 0.048 * stroke - 0.105 * pitch
    thigh.rotation.set(
      tuck + (fore ? 0.74 : 0) * Math.sin(attack * Math.PI),
      s * 0.07,
      s * (0.12 - 0.04 * streamline),
    )
    shank.rotation.set((fore ? 0.38 - 0.16 * skim : -0.11) - 0.12 * streamline + 0.044 * stroke, 0, s * 0.018)
    ankle.rotation.x = -0.39 - 0.184 * streamline - 0.064 * stroke
    ankle.rotation.y = ankle.rotation.z = 0
    if (ground > 0) {
      const to = this.dir.copy(this.target).sub(keel.position).applyQuaternion(inverse).sub(thigh.position)
      const reach = clamp(to.length(), Math.abs(this.a - this.b) + 0.005, this.a + this.b - 0.003)
      to.normalize()
      const axial = (this.a ** 2 - this.b ** 2 + reach ** 2) / (2 * reach)
      const bend = Math.sqrt(Math.max(0, this.a ** 2 - axial ** 2))
      this.pole.set(s * 0.295, 0, fore ? 0.555 : -0.589)
      this.pole.addScaledVector(to, -this.pole.dot(to)).normalize()
      this.knee.copy(to).multiplyScalar(axial).addScaledVector(this.pole, bend)
      this.lower.copy(to).multiplyScalar(reach).sub(this.knee)
      this.upperQ.setFromUnitVectors(this.first, this.knee.normalize())
      this.lowerQ.setFromUnitVectors(this.second, this.lower.normalize())
      thigh.quaternion.slerp(this.upperQ, ground)
      shank.quaternion.slerp(this.orientation.copy(this.upperQ).invert().multiply(this.lowerQ), ground)
      ankle.quaternion.slerp(
        this.orientation.copy(this.lowerQ).invert().multiply(inverse).multiply(this.padQ),
        ground,
      )
    }
    for (let i = -1; i <= 1; i++) {
      const curl = this.curls[i + 1]
      digits[i + 1].rotation.x =
        ground * (curl - 0.55 * this.lift) - (1 - ground) * (0.67 + 0.114 * Math.sin(phase + s + i * 0.6))
    }
  }
}

export class Stride {
  private readonly paws: Paw[]
  private readonly inverse = new Matrix4()
  private readonly inverseQ = new Quaternion()
  private readonly slope = new Quaternion()
  private readonly normal = vec()
  private readonly point = vec()
  private readonly bobQ = new Quaternion()
  private readonly level = new Euler(0, 0, 0, 'YXZ')
  private distance = 0
  private pace = 0
  private impact = 0
  private planted = false

  constructor(
    private readonly keel: Joint,
    limbs: Limb[],
    private readonly support?: Support,
  ) {
    this.paws = limbs.map(limb => new Paw(limb))
  }

  /** Convert world support queries back to metres in the moving root frame.
   * An inaccessible ledge is not a foothold. Do not stretch a limb across it. */
  floor(x: number, z: number) {
    if (!this.support || !this.keel.parent) return -2.5
    const world = this.keel.parent.matrixWorld
    const p = this.point.set(x, -2.5, z).applyMatrix4(world)
    p.y = this.support(p.x, p.z, world.elements[13])
    p.applyMatrix4(this.inverse)
    return Math.abs(p.y + 2.5) < 1.34 ? p.y : -2.5
  }

  update(p: Pose, inhale: number) {
    const { ground, speed, dt, grounded, reset, strength, phase, attack } = p
    const keel = this.keel
    if (reset) {
      this.distance = this.pace = this.impact = 0
      this.slope.identity()
    } else if (grounded && !this.planted) this.impact = 1
    this.planted = grounded
    this.impact = damp(this.impact, 0, 4.65, dt)
    this.pace = damp(this.pace, grounded ? Math.min(1, Math.abs(speed) / 4) : 0, 16, dt)
    if (grounded) this.distance = (this.distance + speed * dt + 3.24) % 3.24
    let settle = 0
    if (ground > 0) {
      if (this.support && keel.parent) {
        keel.parent.updateWorldMatrix(true, false)
        this.inverse.copy(keel.parent.matrixWorld).invert()
      }
      for (const paw of this.paws) paw.sample(this, this.distance, this.pace, Math.sin(Math.PI * attack))
      // Construction order is left fore, left hind, right fore, right hind.
      const [a, b, c, d] = this.paws
      const riseX = (c.height + d.height - a.height - b.height) / (4 * 1.18)
      const riseZ = (b.height + d.height - a.height - c.height) / (2 * 3.389)
      this.normal.set(-clamp(riseX, -0.45, 0.45), 1, -clamp(riseZ, -0.45, 0.45)).normalize()
      this.inverseQ.setFromUnitVectors(up, this.normal)
      this.slope.slerp(this.inverseQ, reset ? 1 : 1 - Math.exp(-dt * 21))
      const plane = (a.height + b.height + c.height + d.height) * 0.25 + 2.5
      settle = clamp(plane, -0.38, 0.38) - 0.048 - 0.26 * this.impact - 0.107 * this.pace
    }
    const beat = Math.sin(phase - 0.66) * strength
    keel.position.y = settle * ground - 0.167 * beat + 0.016 * inhale
    this.bobQ.setFromAxisAngle(this.normal.set(1, 0, 0), -0.027 * beat)
    keel.quaternion.copy(this.bobQ).slerp(this.slope, ground)
    // Level the ribcage in the flare. A high pitch should not bury the
    // ten-metre tail when taking off or the jaw when pulling out of a dive.
    const flare = (1 - ground) * (1 - smoothstep(p.clearance ?? 22, 2.8, 10))
    if (flare > 0) {
      this.inverseQ.setFromEuler(this.level.set(p.pitch, 0, p.bank)).invert()
      keel.quaternion.premultiply(this.bobQ.identity().slerp(this.inverseQ, 0.82 * flare))
    }
    this.inverseQ.copy(keel.quaternion).invert()
    for (const paw of this.paws) paw.update(p, this.inverseQ, keel)
  }
}
