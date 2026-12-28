import { Euler, MathUtils, Quaternion, Vector3, type PerspectiveCamera, type Vector2 } from 'three/webgpu'
import type { Flight } from './flight'
import { clamp, smooth } from './land'

const { damp, degToRad } = MathUtils

/** The follow arm stays in heading space. Following the player's position
 * directly keeps the rig responsive even at full speed or after fast travel. */
export class Chase {
  private readonly previous = new Vector3(Infinity, 0, 0)
  private readonly pivot = new Vector3()
  private readonly eye = new Vector3()
  private readonly offset = new Vector3()
  private readonly orbit = new Euler(0, 0, 0, 'YXZ')
  private readonly reticle = new Vector3()
  private readonly before = new Vector3()
  private readonly after = new Vector3()
  private readonly correction = new Quaternion()
  private bank = 0
  private pitch = 0
  private rush = 0
  private ground = 0
  private focus = 0
  private range = 0
  private extension = 1
  private duck = 0
  private view = 0

  update(
    camera: PerspectiveCamera,
    f: Flight,
    dt: number,
    mouse: Vector2,
    distance: number,
    aiming: boolean,
    reduced: boolean,
  ) {
    const { foot, rider, pos } = f
    const view = foot ? 2 : rider ? 1 : 0
    const reset = dt <= 0 || this.view !== view || this.previous.distanceToSquared(pos) > 20 ** 2
    this.previous.copy(pos)
    this.view = view
    const follow = (value: number, target: number, rate: number) =>
      reset || reduced ? target : damp(value, target, rate, dt)

    this.bank = follow(this.bank, reduced || foot ? 0 : f.bank, 6.5)
    this.pitch = follow(this.pitch, f.pitch, 9)
    this.rush = follow(this.rush, reduced || f.grounded ? 0 : smooth(4, 114, Math.abs(f.speed)), 4.5)
    this.ground = follow(this.ground, f.grounded ? 1 : 0, 7)
    const tilt = (0.4 * f.pitch + 0.6 * this.pitch) * (foot ? 0 : rider ? 0.73 : 0.52)
    const portrait = smooth(1.2, 0.54, camera.aspect)
    // The mounted sightline must pass outside the swept crown even on a phone.
    const shoulder = 1 - portrait * (rider && !foot ? 0.16 : 0.41)
    camera.fov = (rider ? 68 : 57) + this.rush * (rider ? 5 : 8) + 13 * portrait

    // Raise the view over the neck. A wide sideways orbit would put the
    // wrist and membrane directly across the breath on every upstroke.
    const side = (foot ? 1.21 : rider ? 1.52 - this.ground * 0.1 : reduced ? 2.45 : 1.05) * shoulder
    const height = foot ? 3.16 : (rider ? 3.68 : reduced ? 13.8 : 10.5) + 0.8 * this.ground
    const arm = foot ? 4.85 : rider ? 3.16 + this.rush * 0.32 : reduced ? 28.6 : 26.5 + this.rush * 2.4
    this.orbit.set(tilt, f.yaw, this.bank * (rider ? 0.51 : 0.26))
    this.eye.set(side, height, arm).applyEuler(this.orbit).add(pos)
    const pitch = foot ? -0.08 : (rider ? -0.15 : reduced ? -0.181 : -0.169) + 0.015 * portrait
    camera.rotation.set(
      pitch + tilt,
      f.yaw + Math.atan2(side, 175 + arm),
      this.bank * (rider ? 0.17 : 0.115),
      'YXZ',
    )

    // Store a single camera-space sightline on attack. Orbit about the point
    // beneath the cursor as the eye moves, without steering after moving targets.
    if (reset || reduced || foot) this.focus = 0
    if (aiming && !reduced && !foot && this.focus < 0.01) {
      const scale = Math.tan(degToRad(camera.fov * 0.5))
      this.reticle.set(mouse.x * camera.aspect * scale, mouse.y * scale, -1).normalize()
      this.range = reset ? 200 : clamp(distance, 8, 300)
    }
    this.focus = follow(this.focus, aiming && !reduced && !foot ? 1 : 0, aiming ? 8 : 5)
    if (this.focus > 0.001) {
      const blend = smooth(0, 1, this.focus) * Math.min(1, this.range / 85)
      this.offset
        .set((rider ? 0.4 : 2.2) * shoulder, rider ? 0.46 : 4.75, rider ? 0.22 : 4)
        .multiplyScalar(blend)
        .applyEuler(this.orbit)
      this.eye.add(this.offset)
      this.before.copy(this.reticle).applyQuaternion(camera.quaternion)
      this.after.copy(this.before).multiplyScalar(this.range).sub(this.offset).normalize()
      camera.quaternion.premultiply(this.correction.setFromUnitVectors(this.before, this.after))
    }

    // Lower the boom before an arch and wait for the whole arm to leave it.
    // Otherwise it would spring into the deck as soon as the dragon emerged.
    const ceiling = this.underpass(f, dt, reset)
    this.pivot.copy(pos)
    this.pivot.y = Math.min(pos.y + (foot ? 1.4 : 2.55), ceiling)

    // Retract immediately at a wall, then ease out as room opens up. Damping
    // the world-space position instead could carry the camera through a wall.
    const safe = f.collision.camera(this.pivot, this.eye)
    const fraction = safe.distanceTo(this.pivot) / this.eye.distanceTo(this.pivot)
    this.extension = Math.min(fraction, follow(this.extension, fraction, 8))
    camera.position.lerpVectors(this.pivot, this.eye, this.extension)
  }

  private underpass({ collision, pos, speed, yaw }: Flight, dt: number, reset: boolean) {
    const dx = this.eye.x - pos.x
    const dz = this.eye.z - pos.z
    let ceiling = Infinity
    for (let i = 0; i <= 6; i++) {
      const top = collision.ceiling(pos.x + (dx * i) / 6, pos.z + (dz * i) / 6, pos.y - 1)
      ceiling = Math.min(ceiling, top - 0.25)
    }
    let upcoming = ceiling
    const x = Math.sin(yaw)
    const z = Math.cos(yaw)
    for (let d = speed * 0.5; d > 0; d -= 5) {
      const top = collision.ceiling(pos.x - x * d, pos.z - z * d, pos.y)
      upcoming = Math.min(upcoming, top - 0.25)
    }
    const down = Math.max(0, this.eye.y - upcoming)
    const next = damp(this.duck, down, down > this.duck ? 10 : 6, dt)
    this.duck = reset ? down : clamp(next, this.duck - dt * 27, this.duck + dt * 43)
    this.eye.y = Math.min(ceiling, this.eye.y - this.duck)
    return ceiling
  }
}
