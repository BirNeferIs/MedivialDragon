import * as T from 'three/webgpu'
import { Mason, type Finish, type Point } from '../architecture/geometry'
import { caravanserai, forge, house, market, mill, ovdan } from '../architecture/village'
import type { Building } from '../flight'
import { clamp, random, smooth } from '../land'
import { charcoal, type Scorch } from './surface'

const recipes = {
  house,
  forge,
  market,
  ovdan,
  caravanserai(m: Mason) {
    caravanserai(m, m)
  },
  mill(m: Mason) {
    mill(m, new Mason(2))
    m.at(6.83, 2.97, 0, Math.PI / 2, () => mill(new Mason(1), m))
  },
}
export type Fuel = keyof typeof recipes
export type Combustible = Building & { kind: Fuel }
export function combustible(b: Building): b is Combustible {
  return Object.hasOwn(recipes, b.kind)
}

type Range = { end: number; timber: boolean; roof: boolean }
type Piece = Range & {
  start: number
  center: T.Vector3
  half: T.Vector3
}

function isTimber(finish?: Finish) {
  const trim = Array.isArray(finish) ? finish[0] : finish
  return trim === 'oak' || trim === 'stripe'
}

function between(a: Point, b: Point, t: number): Point {
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]
}
function span(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

// Replay the same construction recipe as the intact LOD. Partition long
// masonry into staggered courses, keeping doors, beams and ornaments as
// separate rigid parts. All parts still render in a single indexed draw.
class FractureMason extends Mason {
  private ranges: Range[] = []
  private writing = false

  private piece(finish: Finish | undefined, roof: boolean, draw: () => void) {
    if (this.writing) {
      draw()
      return
    }
    this.writing = true
    const before = this.count
    draw()
    if (this.count > before) this.ranges.push({ end: this.count * 3, timber: isTimber(finish), roof })
    this.writing = false
  }

  override face(...args: Parameters<Mason['face']>) {
    if (this.writing) return super.face(...args)
    const [a, b, c, d, finish] = args
    const roof = args[4] === 'slate' || (isTimber(args[4]) && args[0][1] > 3)
    // Split awnings and pitched tile roofs as well as the blocks below.
    const cols = Math.ceil(Math.max(span(a, b), span(d, c)) / 3.7)
    const rows = Math.ceil(Math.max(span(a, d), span(b, c)) / 3.7)
    if (cols > 1 || rows > 1) {
      const pt = (u: number, v: number) => between(between(a, b, u / cols), between(d, c, u / cols), v / rows)
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < cols; x++)
          this.piece(finish, roof, () =>
            super.face(pt(x, y), pt(x + 1, y), pt(x + 1, y + 1), pt(x, y + 1), finish),
          )
      return
    }
    this.piece(args[4], roof, () => super.face(...args))
  }

  override beam(...args: Parameters<Mason['beam']>) {
    this.piece(args[7] ?? 'oak', Math.min(args[1], args[3]) > 4, () => super.beam(...args))
  }

  override lathe(...args: Parameters<Mason['lathe']>) {
    const [x, y, z, profile, finish] = args
    const [r0, y0] = profile[0]
    const [r1, y1] = profile[profile.length - 1]
    if (Math.min(r0, r1) > 1.5 && y1 - y0 > 1.7) {
      // Segment drums into independent radial courses. Offset each tier
      // half a stone so there is no continuous vertical split in the tower.
      const rows = Math.ceil((y1 - y0) / 2.1)
      const h = (y1 - y0) / rows
      const n = Math.max(9, Math.ceil((Math.PI * (r0 + r1)) / 2.4))
      for (let i = 0; i < rows; i++) {
        const radius = r0 + ((r1 - r0) * (i + 0.5)) / rows - 0.38
        const w = 2 * radius * Math.tan(Math.PI / n)
        this.around(
          x,
          y + y0 + h * i,
          z,
          radius,
          n,
          () => {
            this.piece(finish, false, () => super.block(0, 0, 0, w, h, 0.84, finish, 0.035))
          },
          ((i % 2) * Math.PI) / n,
        )
      }
    } else this.piece(finish, r0 > 1.8 && r1 < 0.4, () => super.lathe(...args))
  }

  private slab(x: number, y: number, z: number, w: number, h: number, d: number, finish: Finish) {
    const nx = Math.ceil(w / 2.5),
      nz = Math.ceil(d / 2.15)
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        this.piece(finish, true, () =>
          super.block(
            x + w * ((i + 0.5) / nx - 0.5),
            y,
            z + d * ((j + 0.5) / nz - 0.5),
            w / nx,
            h,
            d / nz,
            finish,
            0.022,
          ),
        )
      }
    }
  }

  private wall(x: number, y: number, z: number, w: number, h: number, d: number, finish: Finish) {
    const alongX = w >= d
    const length = Math.max(w, d)
    const step = length / Math.ceil(length / 2.29)
    const course = h / Math.ceil(h / 1.32)
    let row = 0
    for (let dy = 0; dy < h - 0.005; dy += course, row++) {
      let offset = 0
      while (offset < length - 0.005) {
        const width = Math.min(length - offset, offset === 0 && row % 2 === 1 ? step * 0.5 : step)
        const mid = offset + (width - length) * 0.5
        this.piece(finish, false, () =>
          super.block(
            x + (alongX ? mid : 0),
            y + dy,
            z + (alongX ? 0 : mid),
            alongX ? width : w,
            course,
            alongX ? d : width,
            finish,
            0.018,
          ),
        )
        offset += width
      }
    }
  }

  override block(...args: Parameters<Mason['block']>) {
    const [x, y, z, w, h, d, finish = 'ashlar'] = args
    if (y + h <= 0.29) return // The buried plinth remains beneath the persistent heap.
    if (!isTimber(finish) && Math.min(w, d) > 3.2 && h > 2.7) {
      const skin = 0.46
      for (const side of [-1, 1]) {
        this.wall(x, y, z + (side * (d - skin)) / 2, w, h, skin, finish)
        this.wall(x + (side * (w - skin)) / 2, y, z, skin, h, d - 2 * skin, finish)
      }
      this.slab(x, y + h - 0.31, z, w, 0.31, d, finish)
      // Rafters span the short side of a room and split at internal posts.
      const alongX = w < d
      const length = Math.min(w, d),
        width = Math.max(w, d)
      const n = Math.ceil(width / 1.5),
        joints = Math.ceil(length / 4)
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < joints; j++) {
          const across = width * ((i + 0.5) / n - 0.5)
          const along = length * ((j + 0.5) / joints - 0.5)
          this.piece('oak', true, () =>
            super.block(
              x + (alongX ? along : across),
              y + h - 0.58,
              z + (alongX ? across : along),
              alongX ? length / joints : 0.24,
              0.26,
              alongX ? 0.24 : length / joints,
              'oak',
            ),
          )
        }
      }
    } else if (!isTimber(finish) && w > 2.7 && d > 2.7 && h < 1 && y > 1) {
      this.slab(x, y, z, w, h, d, finish)
    } else if (!isTimber(finish) && h > 1.8 && Math.max(w, d) > 0.86) {
      this.wall(x, y, z, w, h, d, finish)
    } else if (Math.max(w, h, d) > 4.5) {
      const nx = Math.ceil(w / 4.5),
        ny = Math.ceil(h / 4.5),
        nz = Math.ceil(d / 4.5)
      for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++)
          for (let k = 0; k < nz; k++)
            this.piece(finish, y > 3 && h < 0.64, () =>
              super.block(
                x + w * ((i + 0.5) / nx - 0.5),
                y + (h * j) / ny,
                z + d * ((k + 0.5) / nz - 0.5),
                w / nx,
                h / ny,
                d / nz,
                finish,
              ),
            )
    } else {
      this.piece(finish, y > 3 && h < 0.64, () => super.block(...args))
    }
  }

  layout() {
    const { geometry } = this.mesh('fracture')
    const vertices = geometry.getAttribute('position')
    const index = geometry.getIndex()!
    let start = 0,
      first = 0
    const box = new T.Box3()
    const sample = new T.Vector3()
    const pieces: Piece[] = []
    for (const r of this.ranges) {
      box.makeEmpty()
      let last = first
      for (let i = start; i < r.end; i++) {
        const vertex = index.getX(i)
        last = Math.max(last, vertex + 1)
        box.expandByPoint(sample.fromBufferAttribute(vertices, vertex))
      }
      pieces.push({
        ...r,
        start: first * 3,
        end: last * 3,
        center: box.getCenter(new T.Vector3()),
        half: box.getSize(new T.Vector3()).multiplyScalar(0.5),
      })
      start = r.end
      first = last
    }
    return { geometry, pieces }
  }
}

const templates = new Map<Fuel, ReturnType<FractureMason['layout']>>()
export function layout(kind: Fuel) {
  let model = templates.get(kind)
  if (!model) {
    const m = new FractureMason(1)
    recipes[kind](m)
    model = m.layout()
    templates.set(kind, model)
  }
  return model
}

// Signed distance travelled by a downwind flame. The shader applies the
// same displacement plus a finer, triplanar carbon texture.
export function travel(origin: T.Vector3, p: T.Vector3) {
  return origin.distanceTo(p) - (p.z - origin.z) * 0.31 - (p.y - origin.y) * 0.17
}

type Body = {
  part: Piece
  release: number
  hit: number
  floor: number
  vx: number
  vz: number
  spin: T.Vector3
  sink: number
  position: T.Vector3
}
const spin = new T.Euler()
const rotation = new T.Matrix4()
const gravity = 9.81
const lifetime = 5.9
export class Collapse {
  readonly mesh: T.Mesh
  readonly bodies: Body[]
  readonly timber: Body[]
  private readonly source: T.BufferGeometry
  private last = -1

  constructor(b: Combustible, origin: T.Vector3, scorch: Scorch, floor: (x: number, z: number) => number) {
    const shape = layout(b.kind)
    this.source = shape.geometry
    const geom = this.source.clone()
    ;(geom.getAttribute('normal') as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    ;(geom.getAttribute('position') as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
    // Leave room for fragments which scatter outside the old walls.
    if (geom.boundingSphere) geom.boundingSphere.radius += 10
    this.mesh = new T.Mesh(geom, charcoal())
    this.mesh.name = 'Falling masonry'
    this.mesh.position.set(b.x, b.y, b.z)
    this.mesh.castShadow = this.mesh.receiveShadow = true
    scorch.coat(this.mesh)
    const rand = random((b.x * 2497 + b.z * 1187) | 0)
    const local = origin.clone().sub(this.mesh.position)
    const scale = b.kind === 'caravanserai' ? 62 : 17
    this.bodies = shape.pieces.map(part => {
      const { center: c, roof, half } = part
      const radial = Math.max(1, Math.hypot(c.x, c.z))
      const sign = roof ? -1 : 1
      const speed = sign * (0.62 + rand() * 2.14)
      const vx = (c.x / radial) * speed + (rand() - 0.5) * 1.53
      const vz = (c.z / radial) * speed + (rand() - 0.5) * 1.54 + 0.31
      const release = (roof ? 0 : 0.39) + rand() * 0.27 + clamp(travel(local, c) / scale) * 0.41
      const duration = Math.sqrt((2 * Math.max(0.01, c.y)) / gravity)
      const ground = floor(b.x + c.x + vx * duration, b.z + c.z + vz * duration) - b.y
      // Low resting centre lets adjacent fragments bed into the ash pile
      // instead of balancing on a corner after the final bounce.
      const y = ground + Math.min(0.48, Math.max(0.06, Math.min(half.x, half.y, half.z) * 0.8))
      const hit = Math.sqrt((2 * Math.max(0, c.y - y)) / gravity)
      return {
        part,
        release,
        hit,
        floor: y,
        vx,
        vz,
        spin: new T.Vector3((rand() - 0.5) * 3.78, (rand() - 0.5) * 2.15, (rand() - 0.5) * 3.86),
        sink: 2.57 + rand() * 1.89,
        position: c.clone(),
      }
    })
    this.timber = this.bodies.filter(v => v.part.timber)
  }

  // Closed-form free fall, one inelastic rebound, then friction and burial.
  // Evaluation at an absolute time keeps the motion stable across FPS tiers.
  update(age: number, nearby: boolean) {
    if (age >= lifetime) return false
    if (age - this.last < (nearby ? 1 / 90 : 1 / 24)) return true
    this.last = age
    const { geometry } = this.mesh
    const src = this.source.getAttribute('position').array,
      srcN = this.source.getAttribute('normal').array
    const dst = geometry.getAttribute('position'),
      dstN = geometry.getAttribute('normal')
    const pos = dst.array,
      norm = dstN.array
    for (const body of this.bodies) {
      const { part, hit, release, floor, vx, vz, position: p, spin: w } = body
      const t = Math.max(age - release, 0)
      if (t === 0) continue
      const air = Math.min(t, hit),
        post = t - air,
        bounce = Math.min(post, 0.33 * hit)
      const slide = air + 0.16 * (1 - Math.exp(-post * 6.25))
      const c = part.center
      const loss = smooth(body.sink, body.sink + 1.24, age)
      const shrink = part.timber ? 1 - loss : 1
      p.x = c.x + vx * slide
      p.z = c.z + vz * slide
      p.y =
        post === 0
          ? c.y - gravity * 0.5 * air * air
          : floor +
            gravity * 0.5 * bounce * (0.33 * hit - bounce) -
            loss * (part.timber ? 0.12 : part.half.length() + 0.69)
      rotation.makeRotationFromEuler(spin.set(w.x * slide, w.y * slide, w.z * slide))
      const a = rotation.elements
      for (let i = part.start; i < part.end; i += 3) {
        const x = (src[i] - c.x) * shrink,
          y = (src[i + 1] - c.y) * shrink,
          z = (src[i + 2] - c.z) * shrink
        pos[i] = a[0] * x + a[4] * y + a[8] * z + p.x
        pos[i + 1] = a[1] * x + a[5] * y + a[9] * z + p.y
        pos[i + 2] = a[2] * x + a[6] * y + a[10] * z + p.z
        const nx = srcN[i],
          ny = srcN[i + 1],
          nz = srcN[i + 2]
        norm[i] = a[0] * nx + a[4] * ny + a[8] * nz
        norm[i + 1] = a[1] * nx + a[5] * ny + a[9] * nz
        norm[i + 2] = a[2] * nx + a[6] * ny + a[10] * nz
      }
    }
    dst.needsUpdate = dstN.needsUpdate = true
    return true
  }

  dispose() {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
  }
}
