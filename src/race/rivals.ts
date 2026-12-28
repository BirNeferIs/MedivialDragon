import * as T from 'three/webgpu'
import type { Dragon } from '../dragon'
import type { CaspianRace } from './course'
import { makeRival } from './rival-model'

const { clamp, damp, smoothstep } = T.MathUtils

export class Rivals {
  readonly root = new T.Group()
  private readonly flock: ReturnType<typeof makeRival>[]
  private readonly local = new T.Vector3()
  private readonly localOffset = new T.Vector3()
  private readonly orbit = new T.Quaternion()
  private readonly angles = new T.Euler(0, 0, 0, 'YXZ')

  constructor(private readonly player: Dragon) {
    this.root.name = 'Xəzər yarışı'
    this.root.visible = false
    this.flock = [0, 1, 2].map(i => makeRival(i, player))
    for (const { mesh } of this.flock) this.root.add(mesh)
  }

  update(dt: number, time: number, race: CaspianRace, q: number) {
    const reset = !this.root.visible || dt <= 0 || dt > 0.2
    this.root.visible = race.active
    if (!race.active) return
    const player = this.player.root
    const { x, y, z } = player.rotation
    this.orbit.setFromEuler(this.angles.set(0.52 * x, y, 0.26 * z)).invert()
    for (let i = 0; i < this.flock.length; i++) {
      const r = race.rivals[i]
      const rival = this.flock[i]
      const { mesh } = rival
      const local = this.local.subVectors(r.pos, player.position).applyQuaternion(this.orbit)
      const distance = local.length()
      const range = 440 + 100 * q
      // Both the saddle view and the retracted chase camera lie near this
      // segment. Keep the player's sightline clear during a close overtake.
      const along = clamp((local.x + (local.y - 2) * 9 + local.z * 30) / (1 + 9 ** 2 + 30 ** 2), 0, 1)
      const gap = local.sub(this.localOffset.set(along, 2 + 9 * along, 30 * along)).length()
      const opacity = smoothstep(gap, 14 * mesh.scale.x, 18) * (1 - smoothstep(distance, range - 90, range))
      mesh.visible = opacity > 0.01
      mesh.material.opacity = opacity
      mesh.castShadow = q > 0 && distance < 70 + 38 * q && opacity > 0.5
      const dy = r.pos.y - mesh.position.y
      rival.pitch =
        reset || Math.abs(dy) > 12
          ? 0
          : damp(rival.pitch, clamp(Math.atan2(dy, dt * Math.max(20, r.speed)), -0.32, 0.91), 7, dt)
      mesh.position.copy(r.pos)
      mesh.rotation.set(rival.pitch, r.yaw, r.bank, 'YXZ')
      rival.phase += dt * (4.33 - 0.73 * smoothstep(r.speed, 24, 68) - i * 0.12 + 0.5 * rival.pitch)
      if (mesh.visible) rival.animate(time, r, rival.phase)
    }
  }
}
