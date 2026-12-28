import { Vector3 } from 'three/webgpu'
import { clamp } from '../land'

export interface Rect {
  left: number
  right: number
  near: number
  far: number
}
type Cell = Rect & { center: Vector3; links: Map<Cell, Vector3> }
type Link = { previous: Cell; via: Vector3 }
const contains = (r: Rect, x: number, z: number) => r.left <= x && x <= r.right && r.near <= z && z <= r.far
const cuts = (values: number[]) => [...new Set(values)].sort((a, b) => a - b)

// Each village sits on a level limestone pad. Cut this walkable polygon along
// the wall edges and join adjacent convex cells through their shared portals.
// Inflating each wall by a pedestrian radius keeps shoulders clear of corners.
export class VillageMesh {
  private readonly cells: Cell[] = []
  private readonly walls: Rect[] = []
  readonly bounds: Rect
  constructor(
    x: number,
    z: number,
    readonly y: number,
    buildings: Rect[],
  ) {
    this.bounds = { left: x - 75, right: x + 75, near: z - 63, far: z + 63 }
    for (const b of buildings) {
      if (!contains(this.bounds, (b.left + b.right) / 2, (b.near + b.far) / 2)) continue
      this.walls.push({ left: b.left - 0.82, right: b.right + 0.82, near: b.near - 0.82, far: b.far + 0.82 })
    }
    const xs = cuts([this.bounds.left, this.bounds.right, ...this.walls.flatMap(r => [r.left, r.right])])
    const zs = cuts([this.bounds.near, this.bounds.far, ...this.walls.flatMap(r => [r.near, r.far])])
    const grid = new Map<number, Cell>()
    for (let j = 1; j < zs.length; j++)
      for (let i = 1; i < xs.length; i++) {
        const left = xs[i - 1],
          right = xs[i],
          near = zs[j - 1],
          far = zs[j]
        const center = new Vector3((left + right) / 2, y, (near + far) / 2)
        if (this.walls.some(w => contains(w, center.x, center.z))) continue
        const cell: Cell = { left, right, near, far, center, links: new Map() }
        const index = i + j * xs.length
        this.cells.push(cell)
        grid.set(index, cell)
        const join = (peer: Cell | undefined, portal: Vector3) => {
          if (!peer) return
          cell.links.set(peer, portal)
          peer.links.set(cell, portal)
        }
        join(grid.get(index - 1), new Vector3(left, y, center.z))
        join(grid.get(index - xs.length), new Vector3(center.x, y, near))
      }
  }
  inside(p: Vector3) {
    return contains(this.bounds, p.x, p.z)
  }
  private nearest(p: Vector3) {
    let best = this.cells[0],
      d = Infinity
    const point = new Vector3()
    for (const cell of this.cells) {
      const x = clamp(p.x, cell.left, cell.right),
        z = clamp(p.z, cell.near, cell.far)
      const v = (x - p.x) ** 2 + (z - p.z) ** 2
      if (v < d) {
        best = cell
        point.set(x, this.y, z)
        d = v
      }
      if (!d) break
    }
    return { cell: best, point }
  }
  // Segment/slab test against the padded obstacles, allowing a path tangent
  // to a wall. This is also used to prune unnecessary detours after A*.
  clear(a: Vector3, b: Vector3) {
    const dx = b.x - a.x,
      dz = b.z - a.z
    for (const w of this.walls) {
      const l = w.left + 0.01,
        r = w.right - 0.01,
        n = w.near + 0.01,
        f = w.far - 0.01
      if (
        Math.max(a.x, b.x) <= l ||
        Math.min(a.x, b.x) >= r ||
        Math.max(a.z, b.z) <= n ||
        Math.min(a.z, b.z) >= f
      )
        continue
      if (!dx || !dz) return false
      const t0 = (l - a.x) / dx,
        t1 = (r - a.x) / dx,
        u0 = (n - a.z) / dz,
        u1 = (f - a.z) / dz
      if (Math.max(Math.min(t0, t1), Math.min(u0, u1), 0) < Math.min(Math.max(t0, t1), Math.max(u0, u1), 1))
        return false
    }
    return true
  }
  route(from: Vector3, to: Vector3) {
    const start = this.nearest(from).cell,
      { cell: goal, point: end } = this.nearest(to)
    if (this.clear(from, end)) return [end]
    const cost = new Map<Cell, number>([[start, 0]]),
      back = new Map<Cell, Link>()
    const open = new Set([start])
    while (open.size) {
      let c = start,
        score = Infinity
      for (const candidate of open) {
        const d = cost.get(candidate)! + candidate.center.distanceTo(goal.center)
        if (d < score) {
          c = candidate
          score = d
        }
      }
      if (c === goal) {
        const points = [end]
        while (c !== start) {
          const link = back.get(c)!
          points.unshift(link.via)
          c = link.previous
        }
        const path: Vector3[] = []
        let prev = from
        for (let i = 0; i < points.length; ) {
          let next = points.length - 1
          while (next > i && !this.clear(prev, points[next])) next--
          prev = points[next]
          path.push(prev)
          i = next + 1
        }
        return path
      }
      open.delete(c)
      for (const [neighbor, via] of c.links) {
        const d = cost.get(c)! + c.center.distanceTo(via) + via.distanceTo(neighbor.center)
        if (d >= (cost.get(neighbor) ?? Infinity)) continue
        back.set(neighbor, { previous: c, via })
        cost.set(neighbor, d)
        open.add(neighbor)
      }
    }
    return []
  }
}
