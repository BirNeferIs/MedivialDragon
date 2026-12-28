import { palaceTop } from './architecture/collision'
import { Vector3 } from 'three/webgpu'
import {
  arches,
  castles,
  clamp,
  fields,
  HALF,
  Heightfield,
  sites,
  smooth,
  spawn,
  towers,
  villages,
} from './land'
import type { Site } from './land'

export type Kind =
  | 'palace'
  | 'square'
  | 'round'
  | 'house'
  | 'caravanserai'
  | 'ovdan'
  | 'forge'
  | 'market'
  | 'bridge'
  | 'mill'
export type Building = { kind: Kind; x: number; z: number; y: number; site?: Site; broken: boolean }
export function plan(land: Heightfield) {
  const list: Building[] = []
  function add(kind: Kind, x: number, z: number, site?: Site) {
    list.push({ kind, x, z, y: land.floor(x, z), site, broken: false })
  }
  for (const s of castles) add('palace', sites[s][0], sites[s][1], s)
  for (const s of towers) add(s === 'nardaran' ? 'round' : 'square', sites[s][0], sites[s][1], s)
  add('bridge', sites.bridge[0], sites.bridge[1], 'bridge')
  add('caravanserai', sites.silk[0], sites.silk[1], 'silk')
  for (const [x, z] of villages) {
    for (const dx of [-49, -22, 12, 44])
      for (const dz of [-34, 39]) {
        add(
          dx === 12 && dz === 39
            ? 'market'
            : dx === -49 && dz === -34
              ? 'forge'
              : dx === 44 && dz < 0
                ? 'ovdan'
                : 'house',
          x + dx,
          z + dz,
        )
      }
    add('market', x + 8, z - 7)
  }
  for (const [x, z] of fields) add('mill', x - 64, z - 21)
  return list
}
const dimensions = {
  square: [9, 9, 22],
  round: [9, 9, 25],
  house: [8, 7, 6],
  caravanserai: [30, 24, 11],
  ovdan: [6, 8, 8],
  forge: [7, 5, 6],
  market: [9, 5, 5],
  mill: [8, 6, 10],
} as const
export const perchY = (b: Building) => b.y + (b.kind === 'round' ? 25 : 22)
// Major landmarks keep their load-bearing shell when their gate or parapet is lost.
export const canCollapse = (b: Building) =>
  b.kind !== 'palace' && b.kind !== 'bridge' && b.kind !== 'round' && b.kind !== 'square'
export function villageFootprints(list: Building[]) {
  return list.flatMap(b => {
    if (b.broken || b.kind === 'bridge' || b.kind === 'palace' || !canCollapse(b)) return []
    const [w, d] = dimensions[b.kind]
    return [{ left: b.x - w, right: b.x + w, near: b.z - d, far: b.z + d }]
  })
}
export function bridgeCeiling(x: number) {
  const d = Math.abs(x - sites.bridge[0])
  if (d > 160) return Infinity
  const offset = Math.abs(((d + 32) % 64) - 32)
  if (offset >= 26) return 0
  return 25 + 18 * Math.sqrt(1 - (offset / 26) ** 2)
}
export function buildingTop(b: Building, x: number, z: number, y: number) {
  if (b.broken && canCollapse(b)) return -Infinity
  const dx = Math.abs(x - b.x),
    dz = Math.abs(z - b.z)
  if (b.kind === 'bridge') {
    if (dz > 8.25 || dx > 160 || y + 4 < bridgeCeiling(x)) return -Infinity
    return 51
  }
  if (b.kind === 'palace') {
    return b.y + palaceTop(x - b.x, z - b.z, y - b.y, b.broken)
  }
  const [w, d, h] = dimensions[b.kind]
  if (dx > w || dz > d || (b.kind === 'round' && Math.hypot(dx, dz) > 9)) return -Infinity
  if (b.kind === 'caravanserai' && dx < 20 && dz < 14) return b.y
  return b.y + h
}

export class Collision {
  iceAt: (x: number, z: number) => boolean = () => false
  dry(x: number, z: number) {
    return this.land.ground(x, z) >= 0 || this.iceAt(x, z) || this.at(x, z, 0) > 0
  }
  readonly list: Building[]
  readonly perches: Building[]
  constructor(readonly land: Heightfield) {
    this.list = plan(land)
    this.perches = this.list.filter(b => b.kind === 'round' || b.kind === 'square')
  }
  at(x: number, z: number, y = Infinity) {
    let top = this.land.floor(x, z)
    const [cx, cz, h] = sites.lair
    if (Math.abs(x - cx) < 32 && Math.abs(z - cz) < 19) {
      const d = Math.abs(x - cx)
      if (d > 10 || y > h + 11.5 - 0.68 * d) top = Math.max(top, h + 32 - d * 0.16)
      else if (Math.hypot(x - cx, z - cz) < 9) top = h + 2
    }
    for (const b of this.list) {
      if (Math.abs(b.x - x) > 160 || Math.abs(b.z - z) > 84) continue
      top = Math.max(top, buildingTop(b, x, z, y))
    }
    return top
  }
  ceiling(x: number, z: number, y: number) {
    const [cx, cz, y0] = sites.lair
    const roofY = y0 + 11.4 - 0.68 * Math.abs(x - cx)
    if (Math.abs(x - cx) <= 10 && Math.abs(z - cz) < 19 && y <= roofY + 0.1) return roofY
    if (Math.abs(z - sites.bridge[1]) <= 8.25) {
      const h = bridgeCeiling(x)
      if (h > y + 4) return h - 4.1
    }
    for (const site of castles) {
      const [cx, cz, h] = sites[site]
      if (z - cz < 58 || z - cz > 78 || Math.abs(cx - x) > 7.5) continue
      const d = Math.abs(cx - x) / 7.5
      const roof = h + 11.05 + 10.95 * Math.sqrt((1 - d) * (1 + 0.25 * d))
      if (y < roof - 1) return roof - 1.1
    }
    return Infinity
  }
  /** Keep the view outside walls and hills along the entire chase arm. */
  camera(from: Vector3, desired: Vector3) {
    const out = desired.clone()
    for (let i = 1; i <= 12; i++) {
      const p = from.clone().lerp(desired, i / 12)
      if (p.y < this.at(p.x, p.z, p.y) + 1) {
        out.lerpVectors(from, desired, (i - 1) / 12)
        break
      }
    }
    return out
  }
}
export function windSpeed(ice: boolean, yaw: number) {
  return ((ice ? 315 : 340) - 70 * Math.cos(yaw)) / 3.6
}
export const dayAt = (time: number) => smooth(-0.4, 0.34, Math.cos(((time - 46) / 330) * Math.PI * 2))
export const windAt = (time: number) => smooth(0.72, 0.99, Math.sin(time * 0.058 - 1.4))

export class Flight {
  pos = new Vector3()
  yaw = 0
  pitch = 0
  bank = 0
  speed = 0
  rise = 0
  ice = false
  rider = false
  foot = false
  grounded = false
  energy = 100
  hp = 100
  landing: Vector3 | null = null
  perched: Building | null = null
  walk = false
  private turn = 0
  constructor(public collision: Collision) {
    this.reset()
  }
  reset() {
    const { x, z } = spawn
    this.pos.set(x, this.collision.land.floor(x, z) + 35, z)
    this.yaw = this.speed = this.rise = this.pitch = this.bank = this.turn = 0
    this.grounded = this.foot = false
    this.landing = this.perched = null
    this.hp = this.energy = 100
  }
  forward() {
    return new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw))
  }
  jumpTo(site: Site) {
    const [x, z] = sites[site]
    const height = this.collision.at(x, z)
    const offset = site === 'bridge' ? 133 : site === 'palace' || site === 'baki' ? 235 : 119
    this.pos.set(
      x,
      Math.max(
        height + (site === 'bridge' ? -30 : site === 'palace' || site === 'baki' ? 61 : 34),
        this.collision.at(x, z + offset) + 35,
      ),
      z + offset,
    )
    this.foot = this.grounded = false
    this.yaw = this.speed = this.rise = this.pitch = this.bank = this.turn = 0
    this.landing = this.perched = null
    if (site === 'bridge') {
      this.pos.set(x, 20, z - 89)
      this.yaw = Math.PI
    }
    if (site === 'ramana' || site === 'mardakan' || site === 'nardaran') this.pos.set(x, height + 26, z + 63)
    if (site === 'palace' || site === 'baki') this.pos.set(x, sites[site][2] + 14, z + 173)
    if (site === 'lair') this.pos.set(x, sites[site][2] + 20, z + 86)
    // Arrival heights are relative to the landing approach, including the western ridge.
    this.pos.y = Math.max(this.pos.y, this.collision.at(this.pos.x, this.pos.z, this.pos.y) + 12)
  }
  land() {
    if (this.foot) return
    if (this.grounded || this.landing) {
      this.grounded = false
      this.landing = this.perched = null
      this.rise = 13
      return
    }
    this.speed = 0
    const { x, y, z } = this.pos
    this.perched = this.collision.perches.find(b => Math.hypot(x - b.x, z - b.z) < 72) ?? null
    if (this.perched) this.landing = new Vector3(this.perched.x, perchY(this.perched) + 2.5, this.perched.z)
    else this.landing = new Vector3(x, this.collision.at(x, z, y) + 2.5, z)
  }
  dismount() {
    if (this.foot) {
      this.foot = false
      this.pos.y += 2.5
      this.grounded = false
      this.rise = 8
      return true
    }
    if (!this.rider || !this.grounded || !this.collision.dry(this.pos.x, this.pos.z)) return false
    this.foot = true
    this.pos.y -= 2.5
    this.perched = null
    return true
  }
  tick(dt: number, keys: Set<string>, steer: number, vertical: number) {
    const has = (...k: string[]) => Number(k.some(v => keys.has(v)))
    const { pos } = this
    const follow = (from: number, to: number, rate: number) => to + (from - to) * Math.exp(-dt * rate)
    const turn = clamp(has('KeyA', 'ArrowLeft') - has('KeyD', 'ArrowRight') + steer, -1, 1)
    this.turn = follow(this.turn, turn, this.rider ? 4.8 : 6.7)
    this.yaw += this.turn * dt * (this.foot ? 2.5 : 1.65 - Math.abs(this.speed) * 0.005)
    const run = has('ShiftLeft', 'ShiftRight')
    let climb = clamp(has('Space') - has('ControlLeft', 'ControlRight', 'KeyC') + vertical, -1, 1)
    const forward = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown')
    if (this.landing) {
      const p = this.landing
      if (this.perched && pos.y < p.y) {
        pos.y = Math.min(p.y, pos.y + 52 * dt)
        this.pitch = follow(this.pitch, 0.28, 3)
        return
      }
      const to = p.clone().sub(pos)
      const dist = to.length()
      if (dist < 0.35) {
        pos.copy(p)
        this.grounded = true
        this.landing = null
        this.speed = this.rise = this.pitch = this.bank = 0
        return
      }
      const ratio = Math.min(1, dt * clamp(52 / dist, 0.1, 4))
      pos.lerp(p, ratio)
      pos.y = Math.max(pos.y, this.collision.at(pos.x, pos.z, pos.y) + 2.5)
      this.bank = follow(this.bank, 0, 5)
      this.pitch = follow(this.pitch, 0, 6)
      return
    }
    if (this.grounded && !this.foot && climb > 0) {
      this.grounded = false
      this.perched = null
    }
    if (this.foot && !this.collision.dry(pos.x, pos.z)) this.dismount()
    // Drop with a collapsing roof instead of leaving the player suspended over it.
    if (this.grounded && pos.y > this.collision.at(pos.x, pos.z, pos.y) + (this.foot ? 2 : 4.5)) {
      if (this.foot) this.pos.y = this.collision.at(pos.x, pos.z, pos.y)
      else {
        this.grounded = false
        this.perched = null
      }
    }
    if (this.foot || this.grounded) {
      this.speed = forward * (this.foot ? (run ? 10 : 5) : 8)
      const to = pos.clone().addScaledVector(this.forward(), this.speed * dt)
      const h = this.collision.at(to.x, to.z, pos.y)
      const floor = pos.y - (this.foot ? 0 : 2.5)
      if (Math.abs(h - floor) < 2 && !(this.foot && !this.collision.dry(to.x, to.z) && h === 0)) {
        pos.set(to.x, h + (this.foot ? 0 : 2.5), to.z)
      } else this.speed = 0
      this.walk = Math.abs(this.speed) > 0
      this.restrict()
      return
    }
    this.walk = false
    const max = windSpeed(this.ice, this.yaw)
    const tailwind = Math.cos(this.yaw) < -0.45
    const rush = !!run && forward >= 0 && (this.energy > 1 || tailwind)
    if (rush && !tailwind) this.energy = Math.max(0, this.energy - dt * 10)
    else this.energy = Math.min(100, this.energy + dt * (tailwind ? 18 : 7))
    if (this.energy < 1 && !tailwind) climb = Math.min(0, climb)
    const target = rush ? max : forward === 1 ? max * 0.52 : forward === -1 ? -13 : 0
    this.speed = follow(this.speed, target, forward < 0 ? 3.6 : target === 0 ? 1.85 : 1.74)
    this.rise = follow(this.rise, climb * (run ? 76 : 37), 3.35)
    this.bank = follow(this.bank, this.turn * (0.29 + Math.abs(this.speed) * 0.004), 4.05)
    this.pitch = follow(this.pitch, Math.atan2(this.rise, Math.abs(this.speed) + 30) * 0.73, 4.7)
    const dest = pos.clone().addScaledVector(this.forward(), this.speed * dt)
    dest.y += this.rise * dt
    // A roof is not a landing surface when rising from underneath it.
    const limit = this.collision.ceiling(dest.x, dest.z, pos.y)
    if (dest.y > limit) {
      dest.y = limit
      this.rise = Math.min(0, this.rise)
    }
    const h = this.collision.at(dest.x, dest.z, dest.y)
    const old = this.collision.at(pos.x, pos.z, pos.y)
    if (h > dest.y + 1 && h - old > 3) {
      this.speed = 0
      dest.x = pos.x
      dest.z = pos.z
    }
    const ground = this.collision.at(dest.x, dest.z, dest.y) + 2.5
    if (dest.y < ground && this.rise < 0) this.rise = 0
    dest.y = clamp(dest.y, ground, 2540)
    pos.copy(dest)
    this.restrict()
  }
  private restrict() {
    // The Khazri turns the rider back before reaching the outer terrain edge.
    const edge = Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z))
    if (edge > HALF - 128) {
      const home = Math.atan2(this.pos.x, this.pos.z)
      this.yaw +=
        Math.atan2(Math.sin(home - this.yaw), Math.cos(home - this.yaw)) *
        smooth(HALF - 128, HALF - 10, edge) *
        0.26
      if (edge > HALF - 10) {
        this.pos.x = clamp(this.pos.x, -HALF + 10, HALF - 10)
        this.pos.z = clamp(this.pos.z, -HALF + 10, HALF - 10)
      }
    }
  }
}
export function mapCamera(chase: Vector3, t: number, collision: Collision) {
  const p = chase.clone()
  let exit = 0
  if (Number.isFinite(collision.ceiling(chase.x, chase.z, chase.y))) {
    exit = 0.12
    let end = sites.bridge[1] + (chase.z < sites.bridge[1] ? -13 : 13)
    if (Math.abs(chase.x - sites.lair[0]) < 20) end = sites.lair[1] + 22
    for (const s of castles) if (Math.abs(chase.x - sites[s][0]) < 8) end = sites[s][1] + 88
    p.z += (end - p.z) * smooth(0, exit, t)
  }
  const level = smooth(exit, 1, t)
  const drift = smooth(0.24, 1, t)
  p.x *= 1 - drift
  p.z *= 1 - drift
  p.y += (6000 - p.y) * level
  p.y = Math.max(p.y, collision.at(p.x, p.z, p.y) + 1.8)
  return p
}
export { arches }
