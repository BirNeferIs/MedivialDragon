import * as T from 'three/webgpu'
import type { Dragon } from '../dragon'
import { canCollapse, type Building } from '../flight'
import { clamp, smooth, type Heightfield } from '../land'
import type { Actor } from '../life'
import { fixture, masonry, rubble } from './contact-masonry'
import { ContactProjection } from './contact-projection'
import { quarters } from './plots'
import { gardens } from './gardens'

type Patch = {
  center: T.Vector3
  radius: number
  reach: number
  start: number
  end: number
  building?: Building
  broken: boolean
}
type Door = { x: number; z: number; w: number; d: number; building: Building }
type Foot = { joint: T.Object3D; x: number; y: number; z: number }

const ranges = [139, 195, 251, 307, 363]

// A rider can approach the stairs from any side. Exclude the entire cut
// and the landing, including the frame when the camera is already below it.
function openings(buildings: readonly Building[]) {
  const doors: Door[] = []
  for (const b of buildings) {
    const add = (x: number, z: number, w: number, d: number) =>
      doors.push({ x: b.x + x, z: b.z + z, w, d, building: b })
    switch (b.kind) {
      case 'ovdan':
        add(0, -4.08, 5.36, 3.12)
        add(0, 5, 2.85, 7.3)
        break
      case 'house':
        add(0, 6.4, 1.18, 0.82)
        add(-0.48, 1.16, 1.04, 0.26)
        add(-3.92, 3.16, 0.24, 0.78)
        break
      case 'caravanserai':
        add(0, 20, 4.8, 6.1)
        break
      case 'temple':
        add(0, 0, 23, 21)
        add(0, 25, 3.7, 6)
        break
      case 'palace':
        add(0, 66, 7.8, 14)
        break
      case 'city':
        add(10.5, 67, 18.3, 13)
        break
      case 'maiden':
        add(-11, 0, 3, 1.5)
        break
      case 'mill':
        add(-1.02, 0, 1.27, 7)
        break
      case 'round':
      case 'square':
        add(0, 14, 2.1, 6)
    }
  }
  return doors
}

function feet(actor: Actor) {
  const result: Foot[] = []
  const human = actor.kind === 'villager'
  for (let i = 0; i < (human ? 2 : 4); i++) {
    const joint = actor.root.getObjectByName('leg' + i)
    if (!joint) continue
    // The meshes are in pivot space. Use the boot sole or the bottom
    // of each hoof, so the shadow lifts and softens during the swing.
    const z = human ? 0.044 : i < 2 ? 0.137 : -0.058
    result.push({ joint, x: 0, y: (human ? 0.003 : 0.015) - joint.position.y, z })
  }
  return result
}

export class Contacts {
  readonly root = new T.Group()
  private readonly layer: ContactProjection
  private readonly patches: Patch[] = []
  private readonly nearby: Patch[] = []
  private readonly doors: Door[]
  private readonly courts: Building[]
  private readonly walkers: { actor: Actor; feet: Foot[] }[] = []
  private readonly paws: Foot[] = []
  private readonly boots: Foot[] = []
  private readonly last = new T.Vector3()
  private readonly point = new T.Vector3()
  private lastQuality = -1

  constructor(
    private readonly land: Heightfield,
    buildings: readonly Building[],
    actors: readonly Actor[],
    rocks: T.InstancedMesh,
    private readonly dragon?: Dragon,
  ) {
    const layer = (this.layer = new ContactProjection(land))
    this.root.name = 'Yerli kölgələr'
    this.root.add(layer.mesh)
    this.doors = openings(buildings)
    this.courts = buildings.filter(b => b.kind === 'house' || b.kind === 'caravanserai')
    let start = 0
    const store = (x: number, y: number, z: number, radius: number, building?: Building, broken = false) => {
      const end = layer.count
      if (end === start) return
      this.patches.push({
        center: new T.Vector3(x, y, z),
        radius,
        reach: layer.reach,
        start,
        end,
        building,
        broken,
      })
      start = end
    }
    for (const b of buildings) {
      const large = b.kind === 'palace' || b.kind === 'city' || b.kind === 'bridge'
      layer.reach = large ? 1.26 : 1
      masonry(layer, b)
      store(b.x, b.y, b.z, large ? 125 : 42, canCollapse(b) ? b : undefined)
      if (canCollapse(b)) {
        layer.reach = 0.72
        rubble(layer, b)
        store(b.x, b.y, b.z, b.kind === 'caravanserai' ? 38 : 10, b, true)
      }
    }
    for (const q of quarters) {
      layer.reach = 0.58
      for (const lot of q.lots) fixture(layer, lot)
      store(q.x, q.y, q.z, 82)
    }
    for (const grove of gardens(land)) {
      layer.reach = 0.66
      for (const p of grove.trees) layer.oval(p.x, p.z, 1.76 * p.scale, 1.76 * p.scale, 0, 0.4, 0.32)
      store(grove.x, land.ground(grove.x, grove.z), grove.z, grove.r * 1.42)
    }
    const matrix = new T.Matrix4()
    for (let i = 0; i < rocks.count; i++) {
      rocks.getMatrixAt(i, matrix)
      const m = matrix.elements,
        radius = matrix.getMaxScaleOnAxis()
      const y = land.ground(m[12], m[14])
      if (radius < 0.46 || y < 0.2) continue
      layer.reach = clamp(0.29 + radius * 0.124, 0.35, 1.17)
      layer.rock(matrix)
      store(m[12], y, m[14], radius * 2)
    }
    layer.seal()
    for (const actor of actors) {
      if (actor.kind === 'ship' || actor.kind === 'wheat' || actor.kind === 'saffron') continue
      this.walkers.push({ actor, feet: feet(actor) })
    }
    if (dragon) {
      for (const joint of dragon.skeleton.bones) {
        if (joint.name.startsWith('Ankle ')) this.paws.push({ joint, x: 0, y: -0.3, z: -0.24 })
      }
      for (const joint of dragon.footKnight.getObjectsByProperty('name', 'Boot')) {
        this.boots.push({ joint, x: 0, y: -0.115, z: -0.067 })
      }
    }
  }

  private clearance(x: number, z: number, radius: number) {
    let margin = 0.56
    for (const door of this.doors) {
      if (door.building.broken && canCollapse(door.building)) continue
      const d = Math.max(Math.abs(door.x - x) - door.w, Math.abs(door.z - z) - door.d) - radius
      margin = Math.min(margin, d)
    }
    return smooth(0, 0.56, margin)
  }

  private shadow(p: T.Vector3, yaw: number, w: number, d: number, alpha: number, height: number) {
    const { x, y, z } = p
    // The paving is a real surface above terrain. Keep the entire contact
    // on that surface, clear of both the passages and the edge of the pad.
    let slab: number | undefined
    let edge = Infinity
    for (const b of this.courts) {
      if (b.broken) continue
      const house = b.kind === 'house'
      const inset = Math.min(
        (house ? 7.46 : 19.8) - Math.abs(x - b.x),
        (house ? 6.49 : 13.95) - Math.abs(z - b.z),
      )
      if (inset <= 0) continue
      slab = b.y + (house ? 0.13 : 0.21)
      edge = inset
      break
    }
    const ground = slab ?? this.land.ground(x, z)
    if (ground < 0.21) return
    const lift = smooth(0.014, height, Math.abs(y - ground))
    if (lift >= 1) return
    const size = 1 + 0.34 * lift
    const radius = size * Math.max(w, d)
    const coverage = this.clearance(x, z, radius) * smooth(0, 0.21, edge - radius)
    this.layer.oval(x, z, w * size, d * size, yaw, alpha * coverage * (1 - lift), 0.16, slab)
  }

  private steps(feet: Foot[], yaw: number, w: number, d: number, height: number) {
    for (const { joint, x, y, z } of feet) {
      const bottom = joint.localToWorld(this.point.set(x, y, z))
      this.shadow(bottom, yaw, w, d, 0.39, height)
    }
  }

  private animals(eye: T.Vector3, range: number) {
    const { point, layer } = this
    for (const { actor, feet } of this.walkers) {
      const { root, kind } = actor
      if (actor.dead || !root.visible) continue
      const p = root.position,
        yaw = root.rotation.y
      const distance = p.distanceToSquared(eye)
      layer.reach = kind === 'villager' ? 0.39 : 0.65
      if (distance > (range * layer.reach) ** 2) continue
      if (kind === 'villager') {
        this.shadow(p, yaw, 0.68, 0.73, 0.21, 0.25)
        layer.reach = 0.17
        if (distance < (range * layer.reach) ** 2) this.steps(feet, yaw, 0.27, 0.39, 0.24)
      } else if (kind === 'camel' || kind === 'cart') {
        const cart = kind === 'cart'
        this.shadow(root.localToWorld(point.set(0, 0, cart ? 1.48 : 0)), yaw, 1.07, 1.88, 0.18, 0.77)
        if (cart) this.shadow(root.localToWorld(point.set(0, 0, -1.73)), yaw, 1.81, 2.37, 0.23, 0.86)
        layer.reach = cart ? 0.3 : 0.24
        if (distance >= (range * layer.reach) ** 2) continue
        this.steps(feet, yaw, 0.34, 0.44, 0.27)
        if (cart) {
          for (const x of [-1.044, 1.044])
            for (const z of [-2.658, -0.801]) {
              this.shadow(root.localToWorld(point.set(x, 0, z)), yaw, 0.37, 0.56, 0.35, 0.45)
            }
        }
      } else if (kind === 'well') {
        layer.oval(p.x, p.z, 3.01, 3.01, 0, 0.34, 0.51)
      } else if (kind === 'ballista') {
        layer.oval(p.x, p.z, 2.44, 2.44, 0, 0.29, 0.48, p.y)
      } else {
        layer.reach = 0.35
        layer.oval(p.x, p.z, 0.68, 0.68, 0, 0.35, 0.16)
      }
    }
  }

  private player(eye: T.Vector3) {
    if (!this.dragon) return
    const { root, footKnight } = this.dragon
    this.layer.reach = 0.72
    const reach = this.layer.range.value * this.layer.reach
    if (footKnight.visible && footKnight.position.distanceToSquared(eye) < reach * reach) {
      this.shadow(footKnight.position, footKnight.rotation.y, 0.78, 0.81, 0.18, 0.31)
      this.steps(this.boots, footKnight.rotation.y, 0.33, 0.45, 0.27)
    }
    const { x, y, z } = root.position
    if (
      !root.visible ||
      root.position.distanceToSquared(eye) > reach * reach ||
      y > this.land.ground(x, z) + 5.9
    )
      return
    this.shadow(this.point.set(x, y - 2.5, z), root.rotation.y, 2.73, 4.55, 0.16, 3.36)
    this.steps(this.paws, root.rotation.y, 0.88, 1.24, 0.69)
  }

  update(eye: T.Vector3, quality: number) {
    const { layer, nearby, last } = this
    const range = ranges[quality]
    layer.begin(range)
    if (quality !== this.lastQuality || eye.distanceToSquared(last) > 8 ** 2) {
      this.lastQuality = quality
      last.copy(eye)
      nearby.length = 0
      for (const p of this.patches) {
        if (eye.distanceToSquared(p.center) < (range * p.reach + p.radius + 8) ** 2) nearby.push(p)
      }
    }
    for (const p of nearby) {
      if (!p.building || p.building.broken === p.broken) layer.include(p.start, p.end)
    }
    this.player(eye)
    this.animals(eye, range)
    layer.end()
    this.root.visible = layer.mesh.visible
  }
}
