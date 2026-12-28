import * as T from 'three/webgpu'
import type { FireSource } from '../effects-api'
import type { Building } from '../flight'
import type { Realm } from '../realm'
import { clamp, smooth } from '../land'
import { Ash } from './ash'
import { Collapse, combustible, layout, travel, type Combustible, type Fuel } from './fracture'
import { charcoal, Scorch } from './surface'

const resistance: Record<Fuel, number> = {
  house: 5.6,
  mill: 6.2,
  market: 3.8,
  forge: 5.9,
  ovdan: 6.7,
  caravanserai: 9.3,
}
const glowStart = 0.24
const fallDuration = 1.95
const smokeDuration = 22

type Phase = 'char' | 'glow' | 'collapse' | 'ash'

// Fires appear at the impact and then at two physically separate roof or
// timber joints reached by the spreading mask. Keep the same source vectors
// across frames, even while the supports are falling.
function hearths(building: Combustible, impact: T.Vector3) {
  const { kind, x, y, z } = building
  const offset = new T.Vector3(x, y, z)
  const local = impact.clone().sub(offset)
  const targets = [local]
  let span = 0
  for (const piece of layout(kind).pieces) span = Math.max(span, travel(local, piece.center))
  for (let i = 0; i < 2; i++) {
    let score = 0,
      best = local
    for (const piece of layout(kind).pieces) {
      if (!piece.roof && !piece.timber) continue
      const p = piece.center
      const spread = Math.min(...targets.map(t => t.distanceToSquared(p)))
      const gap = Math.abs(travel(local, p) - span * (i === 0 ? 0.29 : 0.53))
      const rating = (Math.sqrt(spread) / (1 + gap)) * Math.min(1, p.y * 0.33)
      if (rating > score) {
        score = rating
        best = p
      }
    }
    if (score > 0) targets.push(best)
  }
  const sockets = targets.map((p, i) => {
    const pos = p.clone().add(offset)
    return {
      source: { pos, height: 0 },
      distance: travel(local, p),
      base: pos.y,
      height: (i === 0 ? 7.12 : 4.58) * (kind === 'caravanserai' ? 1.76 : 1),
    }
  })
  return { sockets, reach: span + 2.6 }
}

class Fire {
  readonly scorch: Scorch
  readonly hearths: ReturnType<typeof hearths>
  readonly point: T.Vector3
  phase: Phase = 'char'
  age = 0
  spent = 0
  heat = 1
  elapsed = 0
  residue = 0
  fall: Collapse | null = null
  quenched = false

  constructor(
    readonly b: Combustible,
    impact: T.Vector3,
    model: T.Group,
  ) {
    this.point = impact.clone()
    this.scorch = new Scorch(this.point)
    this.hearths = hearths(b, this.point)
    model.getObjectByName('architecture-lod')!.traverse(mesh => {
      if (
        mesh instanceof T.Mesh &&
        (mesh.name.endsWith('-shell') || mesh.name === 'mill-wheel' || mesh.name === 'battlements')
      )
        this.scorch.coat(mesh)
    })
  }

  feed() {
    // Repeated hits keep the timber hot, but cannot skip the glow phase.
    this.heat = 1
  }

  advance(dt: number) {
    this.age += dt
    this.heat = clamp(this.heat - dt * 1.32)
    if (this.spent < 1) {
      const step = (1 + this.heat * 0.64) / resistance[this.b.kind]
      const left = (1 - this.spent) / step
      this.spent = clamp(this.spent + dt * step)
      this.phase = this.spent < glowStart ? 'char' : 'glow'
      if (this.spent < 1) return
      dt = Math.max(0, dt - left)
    }
    this.elapsed += dt
    this.phase = this.elapsed < fallDuration ? 'collapse' : 'ash'
  }

  illuminate(fires: FireSource[], ash: Ash, dt: number, nearby: boolean) {
    const t = this.elapsed
    const { origin, level } = this.scorch
    const glow = smooth(glowStart * 0.6, glowStart + 0.13, this.spent)
    const vigour = this.quenched ? 0 : 1 - smooth(1.1, 6.9, t)
    origin.w = 0.85 + this.hearths.reach * this.spent ** 1.23
    level.set(glow, vigour * (1 + 0.09 * Math.sin(this.age * 14.5) + 0.075 * Math.sin(this.age * 21.7)))
    if (this.quenched) return
    for (const [index, s] of this.hearths.sockets.entries()) {
      const p = s.source.pos
      const f = smooth(s.distance - 0.8, s.distance + 1.84, origin.w)
      if (f <= 0) continue
      p.y = Math.max(this.b.y + 0.4, s.base - 4.905 * Math.max(0, t - 0.12 - index * 0.09) ** 2)
      s.source.height = f * s.height * (0.37 + 0.63 * glow) * vigour * (1 - 0.67 * smooth(0.25, 1.86, t))
      if (s.source.height > 0.34) fires.push(s.source)
      if (!nearby) continue
      const smoke = f * (0.12 + 0.88 * glow) * (1 - smooth(3.5, smokeDuration, t))
      if (smoke > 0.01) ash.plume(p, this.age + index, smoke, index === 0 ? 1.9 : 1.35)
    }
    if (nearby && t < 7) {
      const lifting = t > 0.8 && t < 5.4
      this.residue += dt * (lifting ? 49 : 9) * glow
      const count = Math.floor(this.residue)
      if (count > 0) ash.emit(this.b, this.fall, this.hearths.sockets[0].source.pos, count)
      this.residue -= count
    }
  }

  clear() {
    this.scorch.restore()
    this.fall?.dispose()
    this.fall = null
  }
}

export class Combustion {
  readonly root = new T.Group()
  private readonly fires = new Map<Building, Fire>()
  private readonly ash = new Ash()

  constructor(
    private world: Realm,
    private collapse: (b: Building, impact: T.Vector3) => void,
  ) {
    this.root.name = 'Taxta və daş · yanma və uçqun'
    this.root.add(this.ash.root)
    // Build the fracture templates while the loading screen is up. A hidden
    // representative participates in the existing warmup compile traversal.
    for (const b of world.collision.list) if (combustible(b)) layout(b.kind)
    const warm = new T.Mesh(layout('house').geometry, charcoal())
    warm.name = 'Prewarm · charring'
    new Scorch(new T.Vector3()).coat(warm)
    warm.visible = false
    warm.castShadow = warm.receiveShadow = true
    this.root.add(warm)
  }

  status(b: Building) {
    const e = this.fires.get(b)
    return e ? { phase: e.phase, integrity: 1 - e.spent, reach: e.scorch.origin.w, quenched: e.quenched } : null
  }

  ignite(b: Building, point: T.Vector3) {
    if (!combustible(b) || b.broken) return false
    const existing = this.fires.get(b)
    if (existing) existing.feed()
    else this.fires.set(b, new Fire(b, point, this.world.structures.get(b)!))
    return true
  }

  extinguish(b: Building) {
    const e = this.fires.get(b)
    if (!e || b.broken) return false
    e.clear()
    this.fires.delete(b)
    return true
  }

  coolAsh(point: T.Vector3, radius: number) {
    let cooled = false
    for (const e of this.fires.values())
      if (e.b.broken && !e.quenched) {
        if (e.hearths.sockets.some(s => s.source.pos.distanceToSquared(point) < radius * radius)) {
          e.quenched = true
          cooled = true
        }
      }
    return cooled
  }

  reset() {
    for (const e of this.fires.values()) e.clear()
    this.fires.clear()
    this.ash.clear()
  }

  update(dt: number, eye: T.Vector3, output: FireSource[]) {
    for (const [b, e] of this.fires) {
      const standing = e.spent < 1
      if (b.broken === standing) {
        // Restored a checkpoint or broke a wall independently of this fire.
        e.clear()
        this.fires.delete(b)
        continue
      }
      e.advance(dt)
      if (standing && e.spent >= 1) {
        e.scorch.restore()
        e.fall = new Collapse(e.b, e.point, e.scorch, this.world.collision.land.floor)
        this.root.add(e.fall.mesh)
        this.collapse(b, e.point)
      }
      const nearby = e.point.distanceToSquared(eye) < 430 ** 2
      if (e.fall && !e.fall.update(e.elapsed, nearby)) {
        e.fall.dispose()
        e.fall = null
        e.scorch.restore()
      }
      if (e.elapsed >= smokeDuration || (e.quenched && !e.fall)) {
        e.clear()
        this.fires.delete(b)
        continue
      }
      e.illuminate(output, this.ash, dt, nearby)
    }
    this.ash.flush(dt)
  }
}
