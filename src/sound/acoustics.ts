import type { Vector3 } from 'three/webgpu'
import type { FireSource } from '../effects-api'
import { clamp, coastline, smooth } from '../land'

export type Point = Pick<Vector3, 'x' | 'y' | 'z'>
const tau = 2 * Math.PI
export const soundSpeed = 343

/** Relative coordinates for Web Audio's default listener (forward is -Z).
 * Compute the inverse YXZ rotation once per frame, shared by all voices. */
export class Listener {
  readonly pos = { x: 0, y: 0, z: 0 }
  private ready = false
  private vx = 0
  private vy = 0
  private vz = 0
  private cosY = 1
  private sinY = 0
  private cosX = 1
  private sinX = 0
  private cosZ = 1
  private sinZ = 0
  x = 0
  y = 0
  z = -1
  distance = 0
  doppler = 1

  face(pos: Point, dt: number, yaw: number, pitch: number, roll: number) {
    const dx = pos.x - this.pos.x,
      dy = pos.y - this.pos.y,
      dz = pos.z - this.pos.z
    // Actual motion includes diving, rising, walking and braking against a wall.
    // A checkpoint jump or a map transfer must not pitch-bend the whole scene.
    const move = this.ready && dt > 0 && dx * dx + dy * dy + dz * dz < (170 * dt) ** 2
    this.vx = move ? dx / dt : 0
    this.vy = move ? dy / dt : 0
    this.vz = move ? dz / dt : 0
    this.ready = true
    this.pos.x = pos.x
    this.pos.y = pos.y
    this.pos.z = pos.z
    this.cosY = Math.cos(yaw)
    this.sinY = Math.sin(yaw)
    this.cosX = Math.cos(pitch)
    this.sinX = Math.sin(pitch)
    this.cosZ = Math.cos(roll)
    this.sinZ = Math.sin(roll)
  }

  locate(source: Point) {
    const dx = source.x - this.pos.x,
      dy = source.y - this.pos.y,
      dz = source.z - this.pos.z
    const x = this.cosY * dx - this.sinY * dz,
      z = this.sinY * dx + this.cosY * dz,
      y = this.cosX * dy + this.sinX * z
    this.distance = Math.sqrt(dx * dx + dy * dy + dz * dz)
    this.x = this.cosZ * x + this.sinZ * y
    this.y = this.cosZ * y - this.sinZ * x
    this.z = this.distance < 0.1 ? -1 : this.cosX * z - this.sinX * dy
    const approach = (dx * this.vx + dy * this.vy + dz * this.vz) / Math.max(1, this.distance)
    this.doppler = clamp(1 + approach / soundSpeed, 0.74, 1.26)
  }
}

function fireReach(height: number) {
  return 14 + 12 * Math.min(20, height)
}

/** Select the closest audible source in units of its own radiating size.
 * A nearby lamp shouldn't mask a burning oil well on the next rooftop. */
export function nearbyFire(eye: Point, fires: readonly FireSource[]) {
  let best = 1
  let source: FireSource | undefined
  for (let i = 0; i < fires.length; i++) {
    const fire = fires[i]
    if (fire.height <= 0) continue
    const radius = fireReach(fire.height)
    const dx = fire.pos.x - eye.x,
      dz = fire.pos.z - eye.z,
      dy = fire.pos.y - eye.y
    const weight = (dx * dx + dy * dy + dz * dz) / (radius * radius)
    if (weight < best) {
      best = weight
      source = fire
    }
  }
  return source
}

export function fireLevel(distance: number, height: number) {
  const reach = fireReach(height)
  return smooth(reach, 0, distance) * clamp(height / 8, 0, 1.3)
}

/** Sea sound follows the signed Caspian coast distance. Smaller inland
 * water bodies get ripples but never the full ocean breaker. */
export function surfLevel(pos: Point, ground: number) {
  if (pos.y >= 90) return 0
  const coast = coastline(pos.x, pos.z)
  const sea = smooth(50, 0, coast) * (0.47 + 0.53 * smooth(-156, -8, coast))
  return smooth(90, 3, pos.y) * Math.max(sea, ground < 0 ? 0.18 : 0)
}

/** The shoulder starts its power stroke near 2.4 rad. The outer membrane
 * follows the slower wrist one radian later, even when frames are dropped. */
export function crossesPhase(from: number, to: number, phase: number) {
  return to > from && Math.floor((from - phase) / tau) < Math.floor((to - phase) / tau)
}

/** A compressor can miss short simultaneous transients. Keep the quieter
 * signal linear and smoothly approach a horizontal tangent at ±0.89. */
export function peakCurve() {
  const curve = new Float32Array(2049)
  const knee = 0.78
  for (let i = 0; i < curve.length; i++) {
    const x = (2 * i) / (curve.length - 1) - 1
    const excess = Math.max(0, Math.abs(x) - knee)
    curve[i] = x - (Math.sign(x) * (excess * excess)) / (2 * (1 - knee))
  }
  return curve
}
