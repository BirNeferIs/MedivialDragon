import * as T from 'three/webgpu'
import type { FX, FireSource, Surface } from './effects-api'
import type { GameAudio } from './audio-api'
import type { Realm } from './realm'
import { buildingTop, type Flight, type Building } from './flight'
import { Combustion } from './combustion'
import { combustible } from './combustion/fracture'
import type { Actor } from './life'
import type { Journey, Event } from './journey'
import type { Word } from './words'
import { clamp, sites, type Site } from './land'

type Vec = T.Vector3
type Patch = { node: T.Group; kind: Surface; point: Vec; radius: number; ttl: number }
type Bolt = { mesh: T.Mesh; vel: Vec; friendly: boolean; ttl: number }
type Burning = { actor: Actor; t: number; spread: boolean }

const boltGeometry = new T.CylinderGeometry(0.09, 0.2, 3.4, 7).rotateX(Math.PI / 2)
const naphtha = new T.MeshBasicMaterial({ color: new T.Color(7, 1.35, 0.18) })
const arrow = new T.MeshBasicMaterial({ color: new T.Color(5, 3.8, 1.1) })
const up = new T.Vector3(0, 1, 0)
const hasGate = (b: Building) => b.kind === 'palace' || b.kind === 'city'
export const gates = (b: Building, x = b.x) =>
  new T.Vector3(b.x + (b.kind === 'city' && x > b.x + 10.5 ? 21 : 0), b.y + 10, b.z + 74)
const position = (a: Actor) => a.root.position

export class Combat {
  root = new T.Group()
  patches: Patch[] = []
  mist: { point: Vec; ttl: number }[] = []
  bolts: Bolt[] = []
  burning: Burning[] = []
  fires: FireSource[] = []
  private frozenFire = new Map<FireSource, number>()
  private frozenBuildings = new Map<Building, number>()
  readonly combustion: Combustion
  readonly frost = new T.MeshStandardMaterial({ color: 0xb7e4ff, roughness: 0.24, emissive: 0x17405d })
  private readonly quiver = [new T.Mesh(boltGeometry, arrow), new T.Mesh(boltGeometry, naphtha)]
  private old = new Map<T.Mesh, T.Material | T.Material[]>()
  private hitDelay = 0
  private current = new T.Vector3()
  private aimActor: Actor | null = null
  private aimBuilding: Building | null = null
  private ray = new T.Raycaster()
  private steamPower = 0
  get steam() {
    return this.steamPower
  }
  get locked() {
    return !!this.aimActor || !!this.aimBuilding
  }
  get target() {
    return this.current
  }
  get hidden() {
    return this.steamPower > 0
  }
  attack = 0
  shot = 0
  damage = 0
  constructor(
    readonly world: Realm,
    readonly player: Flight,
    readonly fx: FX,
    readonly audio: GameAudio,
    readonly journey: Journey,
    readonly notify: (key: Word) => void,
  ) {
    this.combustion = new Combustion(world, (b, p) => this.breakWall(b, p))
    // Keep the two real projectile layouts in the preload traversal. Reuse
    // the same render objects as bolts land, including after a restart.
    for (const mesh of this.quiver) mesh.visible = false
    this.root.add(this.combustion.root, ...this.quiver)
    world.collision.iceAt = (x, z) =>
      this.patches.some(
        p => p.kind === 'ice' && (x - p.point.x) ** 2 + (z - p.point.z) ** 2 < (p.radius * 0.84) ** 2,
      )
  }
  reset() {
    for (const b of this.frozenBuildings.keys()) this.coat(b, false)
    this.frozenBuildings.clear()
    this.frozenFire.clear()
    this.combustion.reset()
    for (const patch of [...this.patches]) this.remove(patch)
    for (const mesh of this.quiver) mesh.visible = false
    this.fires.length = this.bolts.length = this.mist.length = this.burning.length = 0
    this.attack = this.shot = this.damage = this.hitDelay = this.steamPower = 0
    this.aimActor = this.aimBuilding = null
  }
  // If an entire objective group was destroyed out of order, the next visit
  // must still offer at least one target. Completed objectives never respawn.
  replenish(site: Site) {
    if (site !== 'sea' && site !== 'balaxani') return
    if (this.journey.data.accomplished.includes(site === 'sea' ? 'ship' : 'burn')) return
    const group = this.world.life.actors.filter(a =>
      site === 'sea'
        ? a.kind === 'ship'
        : a.kind === 'well' &&
          Math.hypot(position(a).x - sites.balaxani[0], position(a).z - sites.balaxani[1]) < 70,
    )
    if (!group.length || group.some(a => !a.dead)) return
    const a = group[0]
    a.dead = a.frozen = a.burning = false
    a.hp = a.maxHp
  }
  private reward(event: Event) {
    if (this.journey.reward(event)) {
      this.audio.play('quest')
      if (this.journey.step === -1) this.notify('complete')
    }
  }
  aim(cam: T.Camera, mouse: T.Vector2) {
    const f = this.player
    this.ray.setFromCamera(mouse, cam)
    const ray = this.ray.ray
    const max = (f.foot ? 130 : 260) + this.journey.data[f.ice ? 'crystal' : 'plasma'] * 20
    this.aimActor = null
    this.aimBuilding = null
    let hit = false
    const step = new T.Vector3()
    for (let d = f.foot ? 1 : f.rider ? 6 : 22; d <= max + 25; d += 1.5) {
      ray.at(d, step)
      const floor = this.world.collision.at(step.x, step.z, step.y)
      if (step.y <= floor) {
        for (const b of this.world.collision.list) {
          if (b.broken || Math.abs(b.x - step.x) > 100 || Math.abs(b.z - step.z) > 84) continue
          if (hasGate(b) && gates(b, step.x).distanceTo(step) < 24) {
            this.aimBuilding = b
            break
          }
          if (
            (combustible(b) || b.kind === 'square' || b.kind === 'round') &&
            buildingTop(b, step.x, step.z, step.y) > b.y
          ) {
            this.aimBuilding = b
            break
          }
        }
        hit = true
        if (!this.aimBuilding) step.y = floor
        break
      }
    }
    // The flight collision survey deliberately smooths away ledges and open
    // eaves. Resolve the actual impact on the nearest shell for the burn mask.
    if (this.aimBuilding && combustible(this.aimBuilding)) {
      const b = this.aimBuilding
      const g = this.world.structures.get(b)!
      const shell = g.getObjectByName(b.kind + '-lod-1')?.getObjectByName(b.kind + '-shell')
      if (shell) {
        shell.updateWorldMatrix(true, false)
        const surface = this.ray.intersectObject(shell, false)[0]
        if (surface && surface.distance <= max + 25) step.copy(surface.point)
      }
    }
    this.current.copy(step)
    const limit = step.distanceTo(ray.origin)
    let best = Infinity
    for (const actor of this.world.life.actors) {
      if (actor.dead || position(actor).distanceToSquared(f.pos) > (max + 20) ** 2) continue
      const q = step.copy(position(actor)).addScaledVector(up, actor.height * 0.47)
      const d = q.distanceTo(ray.origin)
      if (d > limit + actor.radius + 8 || q.sub(ray.origin).dot(ray.direction) < 0) continue
      q.add(ray.origin)
      const diff = Math.sqrt(ray.distanceSqToPoint(q))
      const assist = actor.radius + Math.min(d * 0.047, 11)
      if (diff > assist || diff / assist >= best) continue
      best = diff / assist
      this.aimActor = actor
      this.current.copy(q)
    }
    if (this.aimActor) this.aimBuilding = null
    return hit || this.locked
  }
  private stamp(kind: Surface, point: Vec, radius: number, ttl = 36) {
    if (this.patches.length >= 54) this.remove(this.patches[0])
    const node = this.fx.patch(kind, point.clone(), radius)
    this.patches.push({ kind, node, point: point.clone(), ttl, radius })
  }
  private remove(p: Patch) {
    this.fx.removePatch(p.node)
    this.patches.splice(this.patches.indexOf(p), 1)
  }
  private vapor(at: Vec) {
    this.fx.burst('steam', at, 1.3)
    this.audio.play('steam', at)
    this.mist.push({ point: at.clone(), ttl: 9 })
    this.notify('mist')
  }
  private ignite(a: Actor, ice: boolean) {
    if (a.dead || (ice && a.frozen) || (!ice && a.burning)) return
    const p = position(a)
    if (a.frozen && !ice) this.vapor(p)
    a.frozen = ice
    a.burning = !ice
    if (ice) {
      this.fx.burst('frost', p, a.kind === 'ship' ? 1.9 : 0.7)
      if (a.kind === 'ship') this.reward('ship')
      this.notify('freeze')
    } else {
      const oil = a.kind === 'well'
      if (oil) {
        this.audio.play('oil', p)
        this.fx.burst('oil', p, 1)
        if (Math.hypot(p.x - sites.balaxani[0], p.z - sites.balaxani[1]) < 70) this.reward('burn')
      } else this.fx.burst('flame', p, 0.8)
      this.notify('burn')
      this.burning.push({ actor: a, t: 0, spread: false })
    }
  }
  private shatter(a: Actor) {
    if (a.dead) return
    a.dead = true
    a.burning = false
    this.fx.burst(a.frozen ? 'frost' : 'smash', position(a), a.kind === 'ship' ? 2.8 : 1)
    this.audio.play('smash', position(a))
    if (a.kind === 'ship' || a.kind === 'ballista' || a.kind === 'cart') this.journey.loot()
    this.notify('smash')
  }
  private coat(b: Building, enable: boolean) {
    this.world.structures.get(b)!.traverse(o => {
      if (!(o instanceof T.Mesh)) return
      if (enable && !this.old.has(o)) {
        this.old.set(o, o.material)
        o.material = this.frost
      }
      if (!enable && this.old.has(o)) {
        o.material = this.old.get(o)!
        this.old.delete(o)
      }
    })
  }
  private breakWall(b: Building, point: Vec) {
    if (b.broken) return
    this.world.breakStructure(b)
    if (this.frozenBuildings.delete(b)) this.coat(b, false)
    if (b.site === 'palace') this.reward('gate')
    if (this.combustion.status(b)?.phase === 'collapse') {
      // Structural pieces carry their own momentum. A small ground cloud
      // replaces the generic explosive shards used for a melee strike.
      const floor = new T.Vector3(point.x, b.y + 0.21, point.z)
      if (b.kind !== 'caravanserai') floor.lerp(this.world.structures.get(b)!.position, 0.5)
      this.fx.burst('dust', floor, 1.1)
      this.stamp('ash', floor, b.kind === 'caravanserai' ? 14 : 8, 95)
    } else this.fx.burst('smash', point, 2.55)
    this.audio.play('collapse', point)
    this.notify('smash')
  }
  strike() {
    if (this.attack > 0) return
    this.attack = 1
    this.audio.play('roar')
    this.sweep()
  }
  private sweep() {
    const f = this.player
    for (const a of this.world.life.actors)
      if (position(a).distanceTo(f.pos) < a.radius + (f.foot ? 4 : 17)) this.shatter(a)
    for (const b of this.world.collision.list) {
      const p = hasGate(b) ? gates(b, f.pos.x) : new T.Vector3(b.x, b.y + 4, b.z)
      if (f.perched === b && f.grounded) {
        this.breakWall(b, f.pos)
        if (b.site === 'ramana') this.reward('rampart')
      } else if ((hasGate(b) || this.frozenBuildings.has(b)) && p.distanceTo(f.pos) < (f.foot ? 7 : 32))
        this.breakWall(b, p)
    }
  }
  private surface(p: Vec, ice: boolean) {
    const water = this.world.collision.surface(p.x, p.z) < 0
    const prev = this.patches.find(v => v.point.distanceTo(p) < v.radius * 0.95)
    if (prev) {
      if (prev.kind === 'glass' && ice) {
        this.remove(prev)
        this.notify('shock')
        this.fx.burst('shock', p, 1.8)
        this.audio.play('shock', p)
        this.reward('shock')
        for (const a of this.world.life.actors) if (position(a).distanceTo(p) < 36) this.shatter(a)
        return
      }
      if (prev.kind === 'ice' && !ice) {
        this.remove(prev)
        this.vapor(p)
        this.reward('steam')
        return
      }
      if (prev.kind === 'frozen' && !ice) this.remove(prev)
      else return
    }
    if (water && !ice) return
    this.stamp(water ? 'ice' : ice ? 'frozen' : 'glass', p, water ? 24 : 12)
    if (!water && !ice) this.notify('glass')
    this.fx.burst(ice ? 'frost' : 'flame', p, 0.64)
  }
  breathe(ice: boolean) {
    if (this.hitDelay > 0) return
    this.hitDelay = 0.175
    const p = this.current
    const actor = this.aimActor
    const b = this.aimBuilding
    const size = 11 + this.journey.data[ice ? 'crystal' : 'plasma'] * 6
    if (b && !b.broken) {
      if (ice) {
        if (this.combustion.extinguish(b)) this.vapor(p)
        if (!this.frozenBuildings.has(b)) this.coat(b, true)
        this.frozenBuildings.set(b, 28)
      } else if (this.frozenBuildings.delete(b)) {
        this.coat(b, false)
        this.vapor(p)
      } else this.combustion.ignite(b, p)
      this.fx.burst(ice ? 'frost' : 'flame', p, 0.8)
    }
    if (ice && this.combustion.coolAsh(p, size)) this.vapor(p)
    for (const v of this.world.eternal)
      if (v.pos.distanceTo(p) < size + 6) {
        if (ice) this.frozenFire.set(v, 30)
        else this.frozenFire.delete(v)
      }
    for (const a of this.world.life.actors) {
      if (a === actor || position(a).distanceTo(p) < size + a.radius * 0.8) this.ignite(a, ice)
    }
    if (!b && (!actor || actor.kind === 'ship' || actor.kind === 'well')) {
      const at = p.clone()
      at.y = Math.max(0, this.world.collision.surface(p.x, p.z))
      this.surface(at, ice)
    }
  }
  shoot(from: Vec, to: Vec, friendly = false) {
    const material = friendly ? arrow : naphtha
    let mesh = this.quiver.find(m => m.material === material && !m.visible)
    if (!mesh) {
      mesh = new T.Mesh(boltGeometry, material)
      this.quiver.push(mesh)
      this.root.add(mesh)
    }
    mesh.visible = true
    mesh.position.copy(from)
    mesh.lookAt(to)
    if (!friendly) mesh.scale.set(2.45, 2.45, 1.57)
    const speed = friendly ? 220 : 78
    const vel = to.clone().sub(from)
    const span = vel.length() / speed
    vel.normalize().multiplyScalar(speed)
    vel.y += span * 4.9
    this.bolts.push({ mesh, vel, friendly, ttl: span + 0.15 })
    if (friendly) this.shot = 1
    this.audio.play(friendly ? 'arrow' : 'launch', from)
  }
  private simulateBolts(dt: number) {
    const f = this.player
    this.bolts = this.bolts.filter(b => {
      const p = b.mesh.position
      // Step a fast bolt in small arcs so a delayed frame cannot carry it
      // through a wall or a narrow target before the hit test.
      const steps = Math.max(1, Math.ceil((b.vel.length() * dt) / 1.25)),
        step = dt / steps
      for (let i = 0; i < steps; i++) {
        p.addScaledVector(b.vel, step)
        p.y -= 4.9 * step * step
        b.vel.y -= 9.8 * step
        b.ttl -= step
        let hit = p.y < this.world.collision.at(p.x, p.z, p.y)
        if (!hit && b.friendly) {
          for (const a of this.world.life.actors) {
            if (a.dead || position(a).distanceToSquared(p) > (a.radius + 2.25) ** 2) continue
            if (a.frozen || (a.hp -= 55) <= 0) this.shatter(a)
            else this.ignite(a, false)
            hit = true
            break
          }
        } else if (!hit && p.distanceToSquared(f.pos) < (f.foot ? 2.6 : 5.4) ** 2) {
          f.hp = Math.max(0, f.hp - (f.rider ? 13 - 3 * this.journey.data.armor : 16))
          this.damage = 1
          hit = true
          this.audio.play('hit')
        }
        if (hit || b.ttl <= 0) {
          this.fx.burst(!b.friendly && hit ? 'flame' : 'spark', p, 1)
          b.mesh.visible = false
          return false
        }
      }
      return true
    })
  }
  update(dt: number) {
    this.hitDelay -= dt
    if (this.attack > 0.32) this.sweep()
    this.attack = clamp(this.attack - dt / 0.65)
    this.shot = clamp(this.shot - dt / 0.48)
    this.damage = clamp(this.damage - dt * 2.3)
    const f = this.player
    if (this.damage === 0 && f.grounded) f.hp = Math.min(100, f.hp + dt * 2.4)
    for (let i = this.patches.length - 1; i >= 0; i--) {
      const p = this.patches[i]
      if ((p.ttl -= dt) <= 0) this.remove(p)
    }
    for (const [b, t] of this.frozenBuildings) {
      if (t <= dt) {
        this.coat(b, false)
        this.frozenBuildings.delete(b)
      } else this.frozenBuildings.set(b, t - dt)
    }
    for (const [s, t] of this.frozenFire)
      if (t < dt) this.frozenFire.delete(s)
      else this.frozenFire.set(s, t - dt)
    this.steamPower = 0
    this.mist = this.mist.filter(v => {
      this.steamPower = Math.max(this.steamPower, clamp((57 - v.point.distanceTo(f.pos)) / 32) * clamp(v.ttl))
      return (v.ttl -= dt) > 0
    })
    const { actors } = this.world.life
    this.fires = this.world.eternal.filter(v => !this.frozenFire.has(v))
    for (const a of actors) {
      if (!a.dead && a.kind === 'torch' && !a.frozen)
        this.fires.push({ pos: position(a).clone().addScaledVector(up, 2.45), height: a.burning ? 3 : 1 })
    }
    this.combustion.update(dt, f.pos, this.fires)
    const spread: Actor[] = []
    this.burning = this.burning.filter(v => {
      const a = v.actor,
        p = position(a)
      if (!a.burning || a.frozen || a.dead) return false
      const oil = a.kind === 'well'
      v.t += dt
      if (!v.spread && v.t > (oil ? 0.44 : 1.5)) {
        v.spread = true
        for (const o of actors) {
          if (o === a || o.frozen || o.dead || o.burning) continue
          const q = position(o)
          if (
            (oil && q.distanceTo(p) < 36) ||
            (q.z >= p.z - 1 && q.distanceTo(p) < 29 && (o.kind === 'wheat' || o.kind === 'saffron'))
          )
            spread.push(o)
        }
      }
      if (v.t > (oil ? 45 : a.kind === 'ship' ? 9 : 6)) {
        if (oil) a.burning = false
        else if (a.kind !== 'torch') {
          if (a.kind === 'wheat' || a.kind === 'saffron') this.stamp('ash', p, 16, 95)
          this.shatter(a)
        }
        return false
      }
      if (a.kind !== 'torch') this.fires.unshift({ pos: p, height: oil ? 25 : a.kind === 'ship' ? 19 : 6 })
      return true
    })
    for (const a of spread) this.ignite(a, false)
    this.fires.push(...this.world.torches)
    this.simulateBolts(dt)
  }
}
