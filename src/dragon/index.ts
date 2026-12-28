import * as THREE from 'three/webgpu'
import { Body } from './body'
import { makeSkin, sculptBatches, type SkinSurfaces } from './materials'
import { Rider } from './rider'
import { Rig, type DragonState, type Pose, type Support } from './rig'
import { Tissue } from './tissue'
import { sides, vec } from './sculpt'
import { Wing } from './wings'

export type { DragonState } from './rig'

export class Dragon {
  readonly root = new THREE.Group()
  readonly skeleton: THREE.Skeleton
  readonly mouth: THREE.Object3D
  readonly knight: THREE.Group
  readonly footKnight: THREE.Group

  private readonly skin = makeSkin()
  private readonly body: Body
  private readonly wings: Wing[]
  private readonly rider: Rider
  private readonly tissue: Tissue
  private readonly previous = vec()
  private yaw = 0
  private turnRate = 0
  private lungs = 0.5
  private readonly horn: THREE.SkinnedMesh
  private readonly crystal: THREE.SkinnedMesh
  private phase = 0.42
  get footContact() {
    return this.rider.gait.contact
  }
  get wingPhase() {
    return this.phase
  }
  private ground = 0
  private breath = 0
  private first = true

  constructor(support?: Support) {
    const rig = new Rig()
    const batches = sculptBatches(this.skin.materials)
    this.body = new Body(rig, batches, support)
    this.wings = sides.map(s => new Wing(s, rig, batches))
    this.root.name = 'Ignis'
    this.root.add(rig.body)
    this.root.updateMatrixWorld(true)
    this.skeleton = new THREE.Skeleton(rig.bones)
    const meshes = {} as Record<keyof SkinSurfaces, THREE.SkinnedMesh>
    for (const k of Object.keys(batches) as (keyof SkinSurfaces)[]) {
      const part = new THREE.SkinnedMesh(batches[k].build(), this.skin.materials[k])
      part.name = 'Drake ' + k
      part.bind(this.skeleton, new THREE.Matrix4())
      part.boundingSphere = new THREE.Sphere(vec(), 17)
      part.castShadow = true
      part.receiveShadow = true
      meshes[k] = part
      this.root.add(part)
    }
    this.tissue = new Tissue(meshes.web, [meshes.skin, meshes.plate, meshes.light])
    this.horn = meshes.horn
    this.crystal = meshes.crystal
    this.crystal.visible = false
    this.mouth = this.body.skull.mouth
    this.rider = new Rider(rig.body, this.body.skull.head, this.skin.materials.plate)
    this.knight = this.rider.mounted.root
    this.footKnight = this.rider.onFoot.root
  }

  /** The caller owns navigation and the world transform. Only this rig's
   * geometry, animation, rein simulation and the rider's pose are updated. */
  update(dt: number, state: DragonState) {
    if (this.crystal.visible !== state.ice) {
      this.skin.select(state.ice)
      this.crystal.visible = state.ice
      this.horn.visible = !state.ice
      this.root.name = state.ice ? 'Glacies' : 'Ignis'
    }
    const ground = state.grounded ? 1 : 0
    const reset =
      this.first || dt <= 0 || dt > 0.2 || this.previous.distanceToSquared(this.root.position) > 20 ** 2
    const yaw = this.root.rotation.y
    const delta = yaw - this.yaw
    this.turnRate = reset
      ? 0
      : THREE.MathUtils.damp(
          this.turnRate,
          THREE.MathUtils.clamp(Math.atan2(Math.sin(delta), Math.cos(delta)) / dt, -2.5, 2.5),
          13,
          dt,
        )
    this.yaw = yaw
    this.previous.copy(this.root.position)
    if (reset) {
      this.ground = ground
      this.breath = state.breathing ? 1 : 0
    }
    this.first = false
    this.ground = THREE.MathUtils.damp(this.ground, ground, state.grounded ? 6.4 : 8.2, dt)
    if (Math.abs(ground - this.ground) < 0.001) this.ground = ground
    this.breath = THREE.MathUtils.damp(this.breath, state.breathing ? 1 : 0, 14, dt)
    const glide = THREE.MathUtils.smoothstep(state.speed, 44, 96)
    const strength = (1 - 0.89 * glide) * (1 - this.ground)
    this.phase += dt * (3.91 - 1.11 * glide + 0.66 * Math.max(0, state.pitch))
    const tidal = 0.44 + 0.38 * Math.sin(state.time * 1.76) + 0.073 * Math.sin(state.time * 3.52 - 0.7)
    const inhale = state.breathing ? 0.04 + 0.08 * Math.sin(state.time * 5) ** 2 : tidal + 0.095 * strength
    this.lungs = reset ? inhale : THREE.MathUtils.damp(this.lungs, inhale, state.breathing ? 6.2 : 4.7, dt)
    const pose: Pose = {
      ...state,
      dt,
      reset,
      turnRate: this.turnRate,
      strength,
      ground: this.ground,
      phase: this.phase,
      breath: this.breath,
    }
    this.skin.materials.light.emissiveIntensity = 0.72 + 0.16 * Math.sin(state.time * 3) + this.breath * 1.17
    this.body.update(pose, this.lungs)
    this.tissue.update(pose, this.lungs)
    for (const wing of this.wings) wing.update(pose)
    this.rider.update(dt, pose, this.body.spine)
  }
}
