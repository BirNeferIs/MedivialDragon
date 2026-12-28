import * as THREE from 'three/webgpu'

export const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
export const sides = [-1, 1] as const
export type XYZ = [number, number, number]
export type Knot = [number, number, number, number, number?]
export type Influence = number | [number, number, number]
type Skin = Influence | ((f: number, p: THREE.Vector3) => Influence)

export function chain(slots: number[], distance: number): Influence {
  const t = THREE.MathUtils.clamp(distance, 0, slots.length - 1)
  const i = Math.floor(t)
  return [slots[i], slots[Math.min(slots.length - 1, i + 1)], t - i]
}

interface SweepOptions {
  sides?: number
  steps?: number
  shade?: (f: number, angle: number) => number
  ridge?: (f: number, angle: number) => number
  repeat?: number
  up?: THREE.Vector3
  open?: boolean
}

function component(p: Knot, i: number) {
  return p[i] ?? p[3]
}

// Uniform cubic profile shared by flesh, tendons, claws and ornament.
export function section(path: Knot[], f: number): Required<Knot> {
  const last = path.length - 1
  const x = THREE.MathUtils.clamp(f, 0, 1) * last
  const k = Math.min(last - 1, Math.floor(x))
  const u = x - k
  const a = path[Math.max(0, k - 1)],
    b = path[k]
  const c = path[k + 1],
    d = path[Math.min(last, k + 2)]
  const out: Required<Knot> = [0, 0, 0, 0, 0]
  for (let i = 0; i < 5; i++) {
    const start = component(b, i),
      end = component(c, i)
    const m = (end - component(a, i)) / 2
    const n = (component(d, i) - start) / 2
    out[i] = start + u * (m + u * (3 * (end - start) - 2 * m - n + u * (2 * (start - end) + m + n)))
  }
  out[3] = Math.max(0.0001, out[3])
  out[4] = Math.max(0.0001, out[4])
  return out
}

/** A material batch. Coordinate and four-weight buffers are only built at load time. */
export class Surface {
  private readonly xyz: number[] = []
  private readonly colors: number[] = []
  private readonly uv: number[] = []
  private readonly indices: number[] = []
  private readonly bones: number[] = []
  private readonly weights: number[] = []
  private readonly seams: number[] = []

  get count() {
    return this.xyz.length / 3
  }

  vertex(p: THREE.Vector3, skin: Influence, shade = 1, u = 0, v = 0, other: Influence = 0, blend = 0) {
    const i = this.count
    this.xyz.push(p.x, p.y, p.z)
    this.colors.push(shade, shade, shade)
    this.uv.push(u, v)
    const [a, b, s] = typeof skin === 'number' ? [skin, 0, 0] : skin
    const [c, d, t] = typeof other === 'number' ? [other, 0, 0] : other
    this.bones.push(a, b, c, d)
    this.weights.push((1 - s) * (1 - blend), s * (1 - blend), (1 - t) * blend, t * blend)
    return i
  }

  quad(a: number, b: number, c: number, d: number) {
    this.indices.push(a, b, d, b, c, d)
  }

  sweep(path: Knot[], skin: Skin, opts: SweepOptions = {}) {
    const { sides = 10, steps = 3, shade, ridge, repeat = 1 } = opts
    const n = (path.length - 1) * steps
    const knots = Array.from({ length: n + 1 }, (_, i) => section(path, i / n))
    const base = this.count
    const tangent = vec(),
      x = vec(),
      y = vec(),
      p = vec()
    let v = 0
    for (let i = 0; i <= n; i++) {
      const f = i / n
      const a = knots[Math.max(i - 1, 0)],
        b = knots[Math.min(i + 1, n)]
      const [px, py, pz, rx, ry] = knots[i]
      tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      if (i === 0) {
        x.crossVectors(opts.up ?? vec(0, 1, 0), tangent)
        if (x.lengthSq() < 0.0001) x.crossVectors(vec(0, 0, 1), tangent)
      }
      // Parallel transport keeps ribs on the same side even for sharply curling horns.
      y.crossVectors(tangent, x).normalize()
      x.crossVectors(y, tangent).normalize()
      v += Math.hypot(px - a[0], py - a[1], pz - a[2])
      const w = typeof skin === 'function' ? skin(f, p.set(px, py, pz)) : skin
      const start = this.count
      for (let j = 0; j <= sides; j++) {
        const angle = (2 * Math.PI * j) / sides
        const r = ridge?.(f, angle) ?? 1
        p.set(px, py, pz)
          .addScaledVector(x, r * rx * Math.cos(angle))
          .addScaledVector(y, r * ry * Math.sin(angle))
        const index = this.vertex(p, w, shade?.(f, angle) ?? 1, (j / sides) * repeat, v * 0.65)
        if (i && j) this.quad(index - sides - 2, index - sides - 1, index, index - 1)
      }
      this.seams.push(start, this.count - 1)
    }
    if (!opts.open) {
      const end = this.count - sides - 1
      for (let j = 1; j < sides - 1; j++) {
        this.indices.push(base, base + j + 1, base + j, end, end + j, end + j + 1)
      }
    }
  }

  oval(pos: XYZ, radius: XYZ, skin: Influence, shade = 1, rotation: XYZ = [0, 0, 0], segments = 12) {
    this.shape(
      new THREE.SphereGeometry(1, segments, Math.ceil(0.7 * segments)),
      pos,
      radius,
      skin,
      shade,
      rotation,
    )
  }

  shape(g: THREE.BufferGeometry, pos: XYZ, scale: XYZ, skin: Influence, shade = 1, rotation: XYZ = [0, 0, 0]) {
    const { position, uv } = g.attributes
    const offset = this.count
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation))
    const p = vec(),
      origin = vec(...pos),
      size = vec(...scale)
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).multiply(size).applyQuaternion(q).add(origin)
      this.vertex(p, skin, shade, uv.getX(i), uv.getY(i))
    }
    const idx = g.index
    for (let i = 0; i < (idx?.count ?? position.count); i++) this.indices.push(offset + (idx?.getX(i) ?? i))
    g.dispose()
  }

  build(skinned = true) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    if (skinned) {
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bones, 4))
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weights, 4))
    }
    g.setIndex(this.indices)
    g.computeVertexNormals()
    const normal = g.attributes.normal,
      n = vec(),
      other = vec()
    for (let k = 0; k < this.seams.length; k += 2) {
      const a = this.seams[k],
        b = this.seams[k + 1]
      n.fromBufferAttribute(normal, a).add(other.fromBufferAttribute(normal, b)).normalize()
      normal.setXYZ(a, n.x, n.y, n.z)
      normal.setXYZ(b, n.x, n.y, n.z)
    }
    return g
  }
}
