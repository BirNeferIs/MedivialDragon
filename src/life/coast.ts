import { Group, type Vector3 } from 'three/webgpu'
import type { Collision } from '../flight'
import { Flock } from './flock'
import { Thicket } from './thicket'

/** Scenery only. Birds and low shrubs never participate in aiming or quest counts. */
export class CoastLife {
  readonly root = new Group()
  private readonly flock: Flock
  private readonly thicket: Thicket

  constructor(collision: Collision) {
    this.flock = new Flock(collision)
    this.thicket = new Thicket(collision.land)
    this.root.name = 'Sahil həyatı'
    this.root.add(this.flock.root, this.thicket.root)
  }

  update(time: number, eye: Vector3, quality: number) {
    this.root.visible = eye.y < 1250
    if (!this.root.visible) return
    this.flock.update(time, eye, quality)
    this.thicket.update(time, eye, quality)
  }
}
