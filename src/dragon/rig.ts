import * as THREE from 'three/webgpu'
import { vec, type XYZ } from './sculpt'

export interface DragonState {
  time: number
  ice: boolean
  rider: boolean
  bank: number
  pitch: number
  speed: number
  /** Normalized screen-space reticle, with +Y up. */
  aim?: { x: number; y: number }
  /** Khazri gust envelope, 0–1. */
  wind?: number
  /** Current distance from the keel to the ground, in metres. */
  clearance?: number
  grounded: boolean
  breathing: boolean
  attack: number
  shot: number
  walking: boolean
}

export interface Pose extends DragonState {
  dt: number
  reset: boolean
  turnRate: number
  phase: number
  ground: number
  breath: number
  strength: number
}

/** Highest accessible surface beneath a paw, queried in world coordinates. */
export type Support = (x: number, z: number, y: number) => number

export class Joint extends THREE.Bone {
  readonly rest: THREE.Vector3

  constructor(
    readonly slot: number,
    label: string,
    point: XYZ,
    parent?: Joint,
  ) {
    super()
    this.name = label
    this.rest = vec(...point)
    this.position.copy(this.rest)
    if (parent) {
      this.position.sub(parent.rest)
      parent.add(this)
    }
  }
}

export class Rig {
  readonly bones: Joint[] = []
  readonly body = this.bone('Keel', [0, 0, 0])

  bone(label: string, point: XYZ, parent?: Joint) {
    const b = new Joint(this.bones.length, label, point, parent)
    this.bones.push(b)
    return b
  }
}
