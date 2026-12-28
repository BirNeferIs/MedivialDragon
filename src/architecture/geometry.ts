import * as THREE from 'three/webgpu'
import { masonryMaterial, trims, type Trim } from './atlas'

export type Point = [number, number, number]
type UVRect = [number, number, number, number]
type UVQuad = [number, number, number, number, number, number, number, number]
export type Finish = Trim | number | [Trim, number]
export const TAU = Math.PI * 2
export const GOLD = 0xffcf65
export const IRON = 0x454041
export const DARK = 0x261c19
export const ASH: Finish = ['ashlar', 0xcabdaa]
export const PALE: Finish = ['smooth', 0xfbeccc]
export const WALNUT: Finish = ['oak', 0xbaab98]

// Keep the original finish recipes, including the colour used by both flat
// roof builders. Their UVs select a different coating in the shared atlas.
function surface(finish: Finish): Trim {
  if (typeof finish === 'string') return finish
  const tint = typeof finish === 'number' ? finish : finish[1]
  if (typeof finish !== 'number' && finish[0] !== 'smooth') return finish[0]
  if (tint === GOLD) return 'gold'
  if (tint === IRON) return 'iron'
  if (tint === 0x5d5145) return 'pitch'
  return 'smooth'
}

const colors = new Map<number, THREE.Color>()
function color(value: number) {
  let linear = colors.get(value)
  if (!linear) {
    linear = new THREE.Color(value)
    colors.set(value, linear)
  }
  return linear
}

function length(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

function mix(a: Point, b: Point, s: number): Point {
  return [a[0] + s * (b[0] - a[0]), a[1] + s * (b[1] - a[1]), a[2] + s * (b[2] - a[2])]
}

function same(a: Point, b: Point) {
  return a === b || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2])
}

// Batch all masonry, joinery, tilework and metal into a single indexed draw.
// The local frame always has its visible facade towards +Z and floors at y=0.
export class Mason {
  private p: number[] = []
  private c: number[] = []
  private uv: number[] = []
  private indices: number[] = []
  private turnedNormals: number[] = []
  private ox = 0
  private oz = 0
  private oy = 0
  private cos = 1
  private sin = 0

  constructor(readonly lod: 0 | 1 | 2) {}

  get near() {
    return this.lod === 0
  }
  get far() {
    return this.lod === 2
  }
  get count() {
    return this.indices.length / 3
  }

  at(x: number, y: number, z: number, yaw: number, draw: () => void) {
    const { ox, oy, oz, cos, sin } = this
    this.ox += x * cos + z * sin
    this.oy += y
    this.oz += z * cos - x * sin
    this.cos = cos * Math.cos(yaw) - sin * Math.sin(yaw)
    this.sin = sin * Math.cos(yaw) + cos * Math.sin(yaw)
    draw()
    this.ox = ox
    this.oy = oy
    this.oz = oz
    this.cos = cos
    this.sin = sin
  }

  around(x: number, y: number, z: number, radius: number, n: number, draw: (i: number) => void, phase = 0) {
    for (let i = 0; i < n; i++) {
      const a = phase + (i * TAU) / n
      this.at(x + radius * Math.sin(a), y, z + radius * Math.cos(a), a, () => draw(i))
    }
  }

  // Quads map bottom-left to top-right in their local frame. Edge darkness
  // brings out cornices and recesses even when the sun has no shadow map.
  face(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    finish: Finish = 'ashlar',
    uv?: UVRect | UVQuad,
    bottom = 0.83,
    top = 1,
  ) {
    const trim = surface(finish)
    const tint = typeof finish === 'number' ? finish : typeof finish === 'string' ? 0xffffff : finish[1]
    const [px, py, pw, ph, mw, mh] = trims[trim]
    if (!uv) {
      const w = length(a, b)
      const h = length(a, d)
      if (trim === 'girih' || trim === 'relief') {
        // On vertical door jambs, turn the woven strip through ninety degrees.
        if (h > w * 1.5) {
          const panes = Math.min(8, Math.ceil(h / mw))
          for (let i = 0; i < panes; i++) {
            const l = i / panes,
              r = (i + 1) / panes
            const u = Math.min(1, h / (mw * panes * w))
            this.face(
              mix(a, d, l),
              mix(b, c, l),
              mix(b, c, r),
              mix(a, d, r),
              finish,
              [0, 1, 0, 0, u, 0, u, 1],
              bottom,
              top,
            )
          }
          return
        }
      }
      // Avoid stretching masonry on a long curtain wall or road bed.
      if (
        !this.far &&
        (w > mw * 1.15 || (trim === 'ashlar' && h > mh * 1.15)) &&
        (trim === 'ashlar' || trim === 'relief' || trim === 'girih')
      ) {
        const cols = Math.ceil(w / mw)
        const rows = trim === 'ashlar' ? Math.ceil(h / mh) : 1
        for (let j = 0; j < rows; j++) {
          const l = j / rows,
            r = (j + 1) / rows
          const ll = mix(a, d, l),
            lr = mix(b, c, l),
            ul = mix(a, d, r),
            ur = mix(b, c, r)
          for (let i = 0; i < cols; i++) {
            const left = i / cols,
              right = (i + 1) / cols
            this.face(
              mix(ll, lr, left),
              mix(ll, lr, right),
              mix(ul, ur, right),
              mix(ul, ur, left),
              finish,
              [0, 0, w / (mw * cols), Math.min(h / (mh * rows), 1)],
              bottom + (top - bottom) * l,
              bottom + (top - bottom) * r,
            )
          }
        }
        return
      }
      const span = Math.min(w / mw, 1)
      let offset = 0
      if (trim === 'ashlar' && span < 1) {
        // Avoid repeating the same chip on every merlon. Shift horizontally
        // only, keeping the original 48 px courses aligned with the fire mask.
        const x = this.ox + a[0] * this.cos + a[2] * this.sin
        const z = this.oz + a[2] * this.cos - a[0] * this.sin
        const phase = x * 0.618 + z * 0.414
        offset = (phase - Math.floor(phase)) * (1 - span)
      }
      uv = [offset, 0, offset + span, Math.min(h / mh, 1)]
    }
    const [u0, v0, u1, v1] = uv
    const corners: UVQuad = uv.length === 8 ? uv : [u0, v0, u1, v0, u1, v1, u0, v1]
    const rgb = color(tint)
    const add = ([x, y, z]: Point, index: number, shade: number) => {
      const u = corners[index * 2],
        v = corners[index * 2 + 1]
      this.p.push(this.ox + x * this.cos + z * this.sin, y + this.oy, this.oz + z * this.cos - x * this.sin)
      this.uv.push((px + 6 + u * (pw - 12)) / 4096, 1 - (py + ph - 6 - v * (ph - 12)) / 4096)
      this.c.push(rgb.r * shade, rgb.g * shade, rgb.b * shade)
      return this.p.length / 3 - 1
    }
    const i = add(a, 0, bottom)
    const j = same(a, b) ? i : add(b, 1, bottom)
    const k = same(b, c) ? j : add(c, 2, top)
    const l = same(c, d) ? k : same(a, d) ? i : add(d, 3, top)
    if (i !== j && j !== k) this.indices.push(i, j, k)
    if (k !== l && l !== i) this.indices.push(i, k, l)
  }

  block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    finish: Finish = 'ashlar',
    inset = 0,
  ) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      b = z - d / 2,
      t = y + h
    const a: Point = [l, y, f],
      e: Point = [r, y, f],
      i: Point = [r, y, b],
      k: Point = [l, y, b]
    const A: Point = [l + inset, t, f - inset],
      E: Point = [r - inset, t, f - inset]
    const I: Point = [r - inset, t, b + inset],
      K: Point = [l + inset, t, b + inset]
    const ao = h > 3 ? 0.55 : 0.84
    this.face(a, e, E, A, finish, undefined, ao)
    this.face(e, i, I, E, finish, undefined, ao)
    this.face(i, k, K, I, finish, undefined, ao)
    this.face(k, a, A, K, finish, undefined, ao)
    const top: Finish =
      finish === 'girih' || finish === 'relief' || (finish === PALE && d > 6) ? 'ashlar' : finish
    this.face(A, E, I, K, top, undefined, 0.94)
    if (!this.far) this.face(k, i, e, a, top, undefined, 0.52, 0.52)
  }

  // Revolve a profile with [radius, height] pairs. One shared texture
  // progression around the full circumference prevents radial brick seams.
  lathe(
    x: number,
    y: number,
    z: number,
    profile: [number, number][],
    finish: Finish,
    n = 16,
    cap = true,
    phase = 0,
    polished = false,
  ) {
    const trim = surface(finish)
    const [, , , , mw, mh] = trims[trim]
    const maxR = Math.max(...profile.map(([r]) => r))
    const width = maxR * TAU
    let repeats = 1
    while (width > mw * 1.15 * repeats && n % (repeats * 2) === 0) repeats *= 2
    const period = n / repeats
    const u = Math.min(1, width / repeats / mw)
    const last = profile.length - 1
    const h = profile[last][1] - profile[0][1]
    const v = Math.min(1, h / mh)
    const first: Point = [x, y + profile[0][1], z]
    const end: Point = [x, y + profile[last][1], z]
    const ring = (i: number, j: number): Point => {
      const a = (TAU * i) / n + phase
      const [r, dy] = profile[j]
      return [x + r * Math.sin(a), y + dy, z + r * Math.cos(a)]
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < last; j++) {
        const low = (profile[j][1] - profile[0][1]) / h
        const high = (profile[j + 1][1] - profile[0][1]) / h
        const a = ring(i, j),
          b = ring(i + 1, j),
          c = ring(i + 1, j + 1)
        const d = profile[j + 1][0] ? ring(i, j + 1) : c
        const shade = h > 5 ? 0.48 : 0.24
        const firstPoint = this.p.length / 3
        this.face(
          a,
          b,
          c,
          d,
          finish,
          [((i % period) * u) / period, v * low, (((i % period) + 1) * u) / period, v * high],
          1 - shade * (1 - low),
          1 - shade * (1 - high),
        )
        // Continuous profile normals across duplicated UVs. Leave caps,
        // masonry blocks and sharp ridges on ordinary flat face normals.
        if (polished && this.p.length / 3 - firstPoint === 4) {
          for (let corner = 0; corner < 4; corner++) {
            const k = corner < 2 ? j : j + 1
            const [r0, y0] = profile[Math.max(0, k - 1)]
            const [r1, y1] = profile[Math.min(last, k + 1)]
            const slope = Math.atan2(r0 - r1, y1 - y0)
            const theta = phase + (TAU * (i + Number(corner === 1 || corner === 2))) / n
            const nx = Math.sin(theta) * Math.cos(slope),
              nz = Math.cos(theta) * Math.cos(slope)
            this.turnedNormals.push(
              firstPoint + corner,
              nx * this.cos + nz * this.sin,
              Math.sin(slope),
              nz * this.cos - nx * this.sin,
            )
          }
        }
      }
      if (cap) {
        const top: Finish = finish === PALE && maxR > 6 ? 'ashlar' : finish
        const scale = 1 / Math.max(2 * maxR, top === 'ashlar' ? 40 : mw)
        const a = ring(i, last),
          b = ring(i + 1, last)
        if (profile[last][0])
          this.face(
            a,
            b,
            end,
            end,
            top,
            [
              0.5 + (a[0] - x) * scale,
              0.5 - (a[2] - z) * scale,
              0.5 + (b[0] - x) * scale,
              0.5 - (b[2] - z) * scale,
              0.5,
              0.5,
              0.5,
              0.5,
            ],
            1,
          )
        if (!this.far) this.face(ring(i + 1, 0), ring(i, 0), first, first, finish, undefined, 0.55, 0.55)
      }
    }
  }

  drum(x: number, y: number, z: number, r: number, h: number, finish: Finish = 'ashlar', n = 16, rTop = r) {
    this.lathe(
      x,
      y,
      z,
      [
        [r, 0],
        [rTop, h],
      ],
      finish,
      n,
    )
  }

  // Sloping beam, rail, spoke or diagonal iron strap in the facade plane.
  beam(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    z: number,
    w: number,
    depth: number,
    finish: Finish = 'oak',
  ) {
    const scale = (w * 0.5) / Math.hypot(x1 - x0, y1 - y0)
    const dx = (y1 - y0) * scale,
      dy = (x0 - x1) * scale
    const f = z + depth / 2,
      b = z - depth / 2
    const a: Point = [x0 - dx, y0 - dy, f],
      e: Point = [x0 + dx, y0 + dy, f]
    const i: Point = [x1 + dx, y1 + dy, f],
      k: Point = [x1 - dx, y1 - dy, f]
    const A: Point = [a[0], a[1], b],
      E: Point = [e[0], e[1], b]
    const I: Point = [i[0], i[1], b],
      K: Point = [k[0], k[1], b]
    this.face(a, e, i, k, finish)
    this.face(E, A, K, I, finish)
    this.face(A, a, k, K, finish)
    this.face(e, E, I, i, finish)
    this.face(k, i, I, K, finish)
    this.face(A, E, e, a, finish)
  }

  mesh(name: string) {
    const geometry = new THREE.BufferGeometry()
    geometry.setIndex(this.indices)
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    geometry.computeVertexNormals()
    const normal = geometry.getAttribute('normal')
    const values = this.turnedNormals
    for (let k = 0; k < values.length; k += 4)
      normal.setXYZ(values[k], values[k + 1], values[k + 2], values[k + 3])
    geometry.computeBoundingSphere()
    const mesh = new THREE.Mesh(geometry, masonryMaterial(this.near))
    mesh.castShadow = !this.far
    mesh.receiveShadow = !this.far
    mesh.name = name
    return mesh
  }
}
