import * as THREE from 'three/webgpu'
import { caravan, villager } from './caravan'
import { field, wind } from './crops'
import { Model, part, random } from './model'
import { ballista, sign, torch, well } from './props'
import { ship } from './ship'
import type { VillageMesh } from './navigation'

// Collision radius, nominal target height and hit points in world units.
const sizes = {
  ship: [14, 22, 100],
  camel: [1.95, 3, 80],
  cart: [3.8, 3, 80],
  villager: [0.65, 1.84, 80],
  ballista: [2.8, 3, 100],
  well: [3, 3.8, 80],
  torch: [0.6, 2.8, 80],
  sign: [0.8, 2.5, 80],
  wheat: [15, 1.35, 80],
  saffron: [15, 0.6, 80],
} as const

export type ActorKind = keyof typeof sizes
export type Actor = {
  kind: ActorKind
  root: THREE.Group
  radius: number
  height: number
  burning: boolean
  frozen: boolean
  dead: boolean
  hp: number
  maxHp: number
}

type Weapon = (from: THREE.Vector3, target: THREE.Vector3) => void
type Ground = (x: number, z: number) => number
type Skin = { mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }

type Motion = {
  actor: Actor
  home: THREE.Vector3
  parts: Record<string, THREE.Object3D>
  surfaces: Skin[]
  coating?: THREE.Object3D
  appearance: 'ice' | 'ash' | 'normal'
  phase: number
  elapsed: number
  gait: number
  travel: number
  fright: number
  aimTime: number
  cooldown: number
  recoil: number
  nextTurn: number
  walkTo: THREE.Vector3
  route?: { mesh: VillageMesh; destination: THREE.Vector3; points: THREE.Vector3[]; replan: number }
  rand: () => number
}

const ice = new THREE.MeshStandardMaterial({
  color: 0x98ddff,
  emissive: 0x133353,
  roughness: 0.206,
  metalness: 0.31,
  side: THREE.DoubleSide,
})
const blueIce = new THREE.MeshStandardMaterial({
  color: 0x36527c,
  roughness: 0.13,
  metalness: 0.49,
  side: THREE.DoubleSide,
})
const iceRim = new THREE.MeshStandardMaterial({
  color: 0xa3ecff,
  roughness: 0.244,
  metalness: 0.14,
  vertexColors: true,
  side: THREE.DoubleSide,
  emissive: 0x153a51,
  flatShading: true,
})
const ash = new THREE.MeshStandardMaterial({
  color: 0xb26540,
  emissive: 0x3e0d02,
  roughness: 0.936,
  vertexColors: true,
  side: THREE.DoubleSide,
})

const clamp = THREE.MathUtils.clamp
const tau = Math.PI * 2

function turn(current: number, target: number, maxStep: number) {
  const delta = target - current
  return current + clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -maxStep, maxStep)
}

function frost(kind: ActorKind) {
  const root = new THREE.Group(),
    m = new Model(),
    rand = random(2718)
  const [radius, height] = sizes[kind]
  const field = kind === 'wheat' || kind === 'saffron'
  const ship = kind === 'ship'
  const size = ship ? 3.4 : clamp(0.48 * height, 0.5, 1.75)
  const count = field ? 115 : ship ? 42 : 17
  for (let j = 0; j < count; j++) {
    const a = (tau * j) / count,
      r = 0.42 + 0.48 * rand()
    const x = field ? (rand() - 0.5) * 25 : Math.cos(a) * r * (ship ? 8.42 : 0.88 * radius)
    const z = field ? (rand() - 0.5) * 25 : Math.sin(a) * r * (ship ? 18 : radius)
    const h = size * (rand() + 0.33)
    m.tube(
      [
        [x, -0.095, z],
        [x * 1.013, h * 0.58, z * 1.011],
        [x + (rand() - 0.5) * h * 0.64, h, z + (rand() - 0.5) * h * 0.46],
      ],
      [h * 0.169, h * 0.136, h * 0.002],
      j % 2 ? 0xe9fff9 : 0x8bceff,
      5,
    )
  }
  if (ship) {
    m.body(
      [
        [0, -0.3, 0, 7.418, 16.064],
        [0, 0.158, 0, 7.979, 17.013],
        [0, 0.274, 0, 7.344, 16.764],
      ],
      0xc7e7fe,
      15,
      'y',
    )
  }
  part(root, 'frost', m, [0, 0, 0], iceRim)
  return root
}

const constructors = {
  ship,
  camel: (v: number) => caravan(true, v),
  cart: () => caravan(false, 0),
  villager,
  ballista,
  well,
  sign,
  torch,
}

export class Life {
  villages: VillageMesh[] = []
  readonly root = new THREE.Group()
  readonly actors: Actor[] = []
  private readonly motion: Motion[] = []
  private readonly templates = new Map<string, THREE.Object3D>()
  private readonly sources: THREE.Vector3[] = []
  private readonly origin = new THREE.Vector3()

  constructor(
    private readonly ground: Ground,
    private readonly walkable: Ground = ground,
  ) {
    this.root.name = 'Absheron'
  }

  add(kind: ActorKind, x: number, z: number, y?: number, yaw?: number): Actor {
    const seed = Math.imul(Math.round(379 * x), 4123) ^ Math.round(z * 1171) ^ (this.motion.length * 137)
    const rand = random(seed)
    const [radius, height, maxHp] = sizes[kind]
    const root = new THREE.Group()
    root.name = kind
    root.position.set(x, y ?? (kind === 'ship' ? 0 : this.ground(x, z)), z)
    const road = kind === 'cart' || kind === 'camel'
    const angle = yaw ?? (road ? Math.PI / 2 : 0)
    root.rotation.set(0, angle, 0, 'YXZ')
    if (kind === 'wheat' || kind === 'saffron') {
      const c = Math.cos(angle),
        s = Math.sin(angle)
      root.add(field(kind, (u, v) => this.ground(x + c * u + s * v, z - s * u + c * v) - root.position.y, seed))
    } else {
      const variant = kind === 'villager' || kind === 'camel' ? Math.floor(rand() * 3) : 0
      const key = kind + variant
      if (!this.templates.has(key)) this.templates.set(key, constructors[kind](variant))
      root.add(this.templates.get(key)!.clone())
    }
    const actor: Actor = {
      kind,
      root,
      radius,
      height,
      hp: maxHp,
      maxHp,
      burning: false,
      frozen: false,
      dead: false,
    }
    const parts: Motion['parts'] = {},
      surfaces: Skin[] = []
    root.traverse(object => {
      if (object.name) parts[object.name] = object
      if (object instanceof THREE.Mesh && object.name !== 'flame')
        surfaces.push({ mesh: object, material: object.material })
    })
    const phase = rand() * tau
    this.motion.push({
      actor,
      parts,
      surfaces,
      home: root.position.clone(),
      appearance: 'normal',
      phase,
      elapsed: 0,
      travel: 0,
      fright: 0,
      gait: phase,
      cooldown: 1.19 + rand() * 1.44,
      recoil: 0,
      aimTime: 0,
      nextTurn: rand() * 1.6,
      walkTo: root.position.clone(),
      rand,
    })
    this.actors.push(actor)
    this.root.add(root)
    return actor
  }

  reset() {
    for (const m of this.motion) {
      const a = m.actor
      a.root.position.copy(m.home)
      a.dead = a.burning = a.frozen = false
      a.hp = a.maxHp
      a.root.visible = true
      m.travel = m.fright = m.aimTime = m.recoil = m.elapsed = 0
      m.nextTurn = 1
      m.cooldown = 2
      m.gait = m.phase
      m.walkTo.copy(m.home)
      m.route = undefined
      this.appearance(m)
    }
  }

  private appearance(m: Motion) {
    const { root, kind, frozen, burning } = m.actor
    const next = frozen ? 'ice' : burning ? 'ash' : 'normal'
    if (next === m.appearance) return
    m.appearance = next
    for (const { mesh, material } of m.surfaces) {
      mesh.material = frozen ? (mesh.name === 'oil' ? blueIce : ice) : burning ? ash : material
    }
    if (frozen && !m.coating) {
      const key = 'ice' + kind
      if (!this.templates.has(key)) this.templates.set(key, frost(kind))
      m.coating = this.templates.get(key)!.clone()
      root.add(m.coating)
    }
    if (m.coating) m.coating.visible = frozen
    if (m.parts.flame) m.parts.flame.visible = !frozen
  }

  private danger(m: Motion, player: THREE.Vector3, hidden: boolean) {
    const pos = m.actor.root.position
    let source = !hidden && pos.distanceToSquared(player) < 30 ** 2 ? player : null
    for (const p of this.sources) {
      if (p !== pos && p.distanceToSquared(pos) < 25 ** 2) {
        source = p
        break
      }
    }
    return source
  }

  private road(m: Motion, dt: number, player: THREE.Vector3, hidden: boolean) {
    const { root, burning } = m.actor
    const pos = root.position,
      { home, parts } = m
    const threat = this.danger(m, player, hidden)
    m.fright = burning || threat ? 4.5 : Math.max(0, m.fright - dt)
    const speed = m.fright ? 6.3 : 2.26
    // The route parameters deliberately match across the caravan. Do not use
    // actor-specific gait phase for travel, or the animals slowly bunch up.
    m.travel += speed * dt
    const t = m.travel / 155
    const previous = pos.x
    pos.x = home.x + Math.sin(t) * 155
    const lane = m.fright ? (threat && threat.z > home.z ? -6.5 : 6.5) : 0
    const targetZ = home.z + lane + 1.297 * Math.sin(t * 5.9)
    pos.z += clamp(targetZ - pos.z, -dt * 2.32, dt * 2.32)
    pos.y = this.ground(pos.x, pos.z)
    const yaw = Math.atan2(Math.cos(t), 0.044 * Math.cos(t * 5.9) + (targetZ - pos.z) * 0.172)
    root.rotation.y = turn(root.rotation.y, yaw, 2.9 * dt)
    const heading = Math.sin(root.rotation.y)
    const slope = (this.ground(pos.x + 1, pos.z) - this.ground(pos.x - 1, pos.z)) / 2
    root.rotation.x = -Math.atan(slope * heading)
    const stride = Math.abs(pos.x - previous)
    m.gait += stride * 3.169
    const weight = Math.min(1, Math.abs(Math.cos(t)) * 3)
    for (let i = 0; i < 4; i++) {
      const phase = i === 0 || i === 3 ? 0 : Math.PI
      const step = Math.sin(m.gait + phase + (i > 1 ? 0.516 : 0))
      parts['leg' + i].rotation.x = step * (m.fright ? 0.404 : 0.234) * weight
    }
    parts.head.rotation.x = Math.sin(m.gait) * 0.046 + Math.sin(m.elapsed * 0.867 + m.phase) * 0.028
    parts.body.position.y = 0.022 * Math.cos(m.gait * 2) * weight
    if (parts.wheel0) {
      parts.wheel0.rotation.x += stride / 0.596
      parts.wheel1.rotation.x = parts.wheel0.rotation.x
    }
  }

  private pedestrian(m: Motion, dt: number, player: THREE.Vector3, hidden: boolean) {
    const {
      home,
      parts,
      walkTo,
      actor: { root, burning },
      rand,
    } = m
    const pos = root.position
    const threat = this.danger(m, player, hidden)
    if (threat || burning) {
      m.fright = 3.4
      if (threat) {
        const a = Math.atan2(pos.x - threat.x, pos.z - threat.z)
        walkTo.set(home.x + 21 * Math.sin(a), home.y, home.z + 21 * Math.cos(a))
      } else if (m.nextTurn < m.elapsed) {
        walkTo.set(home.x + (rand() - 0.5) * 28, home.y, home.z + (rand() - 0.5) * 28)
        m.nextTurn = m.elapsed + 2.7
      }
    } else if ((m.fright = Math.max(0, m.fright - dt)) === 0 && m.elapsed >= m.nextTurn) {
      const a = rand() * tau,
        r = 1.625 + rand() * 6.19
      walkTo.set(home.x + r * Math.cos(a), home.y, home.z + r * Math.sin(a))
      m.nextTurn = m.elapsed + 4.8 + rand() * 6.73
    }
    const mesh = this.villages.find(v => v.inside(home))
    let goal = walkTo
    if (mesh) {
      if (
        !m.route ||
        m.route.mesh !== mesh ||
        (m.route.replan <= m.elapsed && m.route.destination.distanceToSquared(walkTo) > 0.01)
      ) {
        m.route = {
          mesh,
          destination: walkTo.clone(),
          points: mesh.route(pos, walkTo),
          replan: m.elapsed + 0.26,
        }
      }
      const path = m.route.points
      if (path.length > 0 && path[0].distanceToSquared(pos) < 0.04) path.shift()
      goal = path[0] ?? pos
    }
    const dx = goal.x - pos.x,
      dz = goal.z - pos.z,
      d = Math.hypot(dx, dz)
    const speed = m.fright ? 4.79 : 1.43
    let stride = d > 0.178 ? Math.min(speed * dt, d) : 0
    if (stride > 0) {
      root.rotation.y = turn(root.rotation.y, Math.atan2(dx, dz), dt * 6.57)
      const x = pos.x + (stride * dx) / d,
        z = pos.z + (stride * dz) / d,
        y = this.walkable(x, z)
      if (y < 0 || Math.abs(y - pos.y) > 0.32 + stride * 0.7) {
        stride = 0
        walkTo.copy(pos)
        m.nextTurn = m.elapsed + 0.7
      } else pos.set(x, y, z)
    }
    m.gait += stride * 4.92
    const step = stride > 0 ? Math.sin(m.gait) * (m.fright ? 0.698 : 0.445) : 0
    parts.leg0.rotation.x = parts.arm1.rotation.x = step
    parts.leg1.rotation.x = parts.arm0.rotation.x = -step
    parts.body.position.y = (stride > 0 ? 0.022 * Math.cos(m.gait * 2) : 0) + 0.007 * Math.sin(m.elapsed * 2.1)
  }

  private sail(m: Motion, dt: number) {
    const {
      home,
      phase,
      elapsed,
      parts,
      actor: { root },
    } = m
    m.travel += dt * (4.75 + 0.48 * Math.sin(phase))
    const t = m.travel / 126
    root.position.z = home.z + Math.sin(t) * 126
    root.position.x = home.x + 6.47 * (Math.cos(t) - 1)
    root.position.y = home.y + Math.sin(phase + elapsed * 1.317) * 0.132
    root.rotation.y = turn(root.rotation.y, Math.atan2(-0.052 * Math.sin(t), Math.cos(t)), dt * 0.657)
    root.rotation.z = Math.sin(phase + elapsed * 1.183) * 0.037
    root.rotation.x = Math.sin(phase * 0.839 + elapsed * 0.718) * 0.016
    parts.sails.rotation.y = Math.sin(elapsed * 1.764 + phase) * 0.022
  }

  private sight(from: THREE.Vector3, to: THREE.Vector3, distance: number) {
    const samples = Math.max(4, Math.ceil(distance / 9))
    for (let j = 1; j < samples; j++) {
      const t = j / samples
      const x = from.x + (to.x - from.x) * t,
        z = from.z + (to.z - from.z) * t
      if (this.ground(x, z) > from.y + (to.y - from.y) * t) return false
    }
    return true
  }

  private defend(m: Motion, dt: number, player: THREE.Vector3, hidden: boolean, shoot: Weapon) {
    const { root, kind, burning } = m.actor
    const deck = kind === 'ship'
    const pos = root.position
    const d = player.distanceTo(pos)
    m.cooldown = Math.max(0, m.cooldown - dt)
    m.recoil = Math.max(0, m.recoil - dt * 3.73)
    if (!deck) m.parts.bow.position.z = -0.378 * m.recoil
    // The new Balaxanı approach is ~296 m from Ramana. A stationary player
    // reading the first objective must be outside the tower's attack radius.
    if (hidden || burning || d > (deck ? 270 : 280) || d < 3) {
      m.aimTime = 0
      return
    }
    const from = this.origin.copy(pos)
    if (deck) {
      from.y += 4.67
      from.x += Math.sin(root.rotation.y) * 10.81
      from.z += Math.cos(root.rotation.y) * 10.81
    } else {
      const dx = player.x - pos.x,
        dz = player.z - pos.z
      const yaw = Math.atan2(dx, dz)
      const elevation = clamp(Math.atan2(player.y - pos.y - 2.047, Math.hypot(dx, dz)), -0.38, 1.29)
      root.rotation.y = turn(root.rotation.y, yaw, 2.27 * dt)
      const bow = m.parts.bow
      bow.rotation.x = turn(bow.rotation.x, -elevation, 1.9 * dt)
      from.y += 2.06 + Math.sin(elevation) * 2.237
      from.x += Math.sin(yaw) * Math.cos(elevation) * 2.237
      from.z += Math.cos(yaw) * Math.cos(elevation) * 2.237
      if (Math.cos(root.rotation.y - yaw) < 0.976 || Math.abs(bow.rotation.x + elevation) > 0.239) {
        m.aimTime = 0
        return
      }
    }
    if (!this.sight(from, player, d)) {
      m.aimTime = 0
      return
    }
    m.aimTime += dt
    if (dt > 0 && m.aimTime > 0.63 && m.cooldown <= 0) {
      shoot(from.clone(), player.clone())
      m.cooldown = (deck ? 5.4 : 3.97) + m.rand() * 1.04
      m.aimTime = 0
      m.recoil = 1
    }
  }

  update(dt: number, time: number, player: THREE.Vector3, hidden: boolean, shoot: Weapon) {
    this.sources.length = 0
    for (const actor of this.actors) {
      if (actor.burning && !actor.dead && !actor.frozen) this.sources.push(actor.root.position)
    }
    wind(time)
    for (const m of this.motion) {
      const { actor, parts } = m
      actor.root.visible = !actor.dead
      if (actor.dead) continue
      this.appearance(m)
      if (actor.frozen || dt <= 0) continue
      m.elapsed += dt
      switch (actor.kind) {
        case 'cart':
        case 'camel':
          this.road(m, dt, player, hidden)
          break
        case 'villager':
          this.pedestrian(m, dt, player, hidden)
          break
        case 'ship':
          this.sail(m, dt)
          this.defend(m, dt, player, hidden, shoot)
          break
        case 'ballista':
          this.defend(m, dt, player, hidden, shoot)
          break
        case 'torch': {
          const scale = actor.burning ? 3 : 1
          parts.flame.scale.set(scale, scale * (0.93 + Math.sin(time * 9.5 + m.phase) * 0.16), scale)
          parts.flame.rotation.z = Math.sin(time * 7.4 + m.phase) * 0.076 - 0.188
          break
        }
      }
    }
  }
}
