import * as THREE from 'three/webgpu'
import { noise, random } from '../land'
export { random }

// Meshes are built once per archetype. Keep independently animated parts separate,
// but merge fixed trim, rigging, clothes, etc. into the parent vertex buffer.
export type Point = [number, number, number]
type Ring = [number, number, number, number, number]
const tau = 2 * Math.PI
const pigment = new THREE.Color()
const up = new THREE.Vector3(0, 1, 0)
const right = new THREE.Vector3(1, 0, 0)
export const brass = 0xd9a34e
export const iron = 0x38323a
export const rope = 0xb28b58
export const oak = 0x815031
export const darkOak = 0x492a21
export const linen = 0xe4c997
export const teal = 0x1a676d
export const red = 0x9c2830

export class Model {
  private positions: number[] = []
  private colors: number[] = []
  private faces: number[] = []
  private noise = random(783)

  vertex([x, y, z]: Point, color: number, shade = 1) {
    const { r, g, b } = pigment.setHex(color)
    const t = shade * (0.94 + this.noise() * 0.12)
    this.colors.push(r * t, g * t, b * t)
    this.positions.push(x, y, z)
    return this.positions.length / 3 - 1
  }

  tri(a: number, b: number, c: number) {
    this.faces.push(a, b, c)
  }

  quad(a: number, b: number, c: number, d: number) {
    this.faces.push(a, b, c, a, c, d)
  }

  panel(a: Point, b: Point, c: Point, d: Point, color: number, shade = 1) {
    this.quad(
      this.vertex(a, color, shade),
      this.vertex(b, color, shade),
      this.vertex(c, color, shade),
      this.vertex(d, color, shade),
    )
  }

  // Join a series of cross-sections with an orthogonal frame at each station.
  private sweep(rows: Ring[], color: number, sides: number, circular: boolean, axis?: 'x' | 'y' | 'z') {
    const dir = new THREE.Vector3()
    const u = new THREE.Vector3(1, 0, 0)
    const v = new THREE.Vector3()
    let first = 0
    for (let i = 0; i < rows.length; i++) {
      const [x, y, z, rx, ry] = rows[i]
      if (axis) {
        if (axis === 'y') dir.set(0, 1, 0)
        if (axis === 'x') dir.set(1, 0, 0)
        if (axis === 'z') dir.set(0, 0, 1)
      } else {
        const a = rows[Math.max(0, i - 1)],
          b = rows[Math.min(rows.length - 1, i + 1)]
        dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()
      }
      if (Math.abs(u.dot(dir)) > 0.985) u.copy(Math.abs(dir.y) > 0.98 ? right : up)
      v.crossVectors(dir, u).normalize()
      u.crossVectors(v, dir)
      const offset = this.positions.length / 3
      if (i === 0) first = offset
      for (let j = 0; j < sides; j++) {
        const a = (tau * j) / sides
        const s = rx * Math.cos(a),
          t = ry * Math.sin(a)
        const dy = u.y * s + v.y * t
        this.vertex(
          [x + u.x * s + v.x * t, y + dy, z + u.z * s + v.z * t],
          color,
          0.94 + (0.16 * dy) / Math.max(rx, ry, 0.001),
        )
      }
      if (i > 0 || circular) {
        const prev = i > 0 ? offset - sides : offset + (rows.length - 1) * sides
        for (let j = 0; j < sides; j++) {
          const k = (j + 1) % sides
          this.quad(prev + j, prev + k, offset + k, offset + j)
        }
      }
      if (!circular && i === rows.length - 1) {
        for (let j = 1; j + 1 < sides; j++) {
          this.tri(first, first + j + 1, first + j)
          this.tri(offset, offset + j, offset + j + 1)
        }
      }
    }
  }

  body(rows: Ring[], color: number, sides = 16, axis: 'x' | 'y' | 'z' = 'z') {
    this.sweep(rows, color, sides, false, axis)
  }

  lathe(x: number, z: number, rows: [number, number][], color: number, sides = 16) {
    this.body(
      rows.map(([y, r]) => [x, y, z, r, r]),
      color,
      sides,
      'y',
    )
  }

  oval([x, y, z]: Point, [rx, ry, rz]: Point, color: number, sides = 12) {
    const rows: Ring[] = []
    const n = Math.max(4, Math.round(sides * 0.65))
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * Math.PI
      const r = Math.max(0.01, Math.cos(a))
      rows.push([x, y, z + rz * Math.sin(a), rx * r, ry * r])
    }
    this.body(rows, color, sides)
  }

  tube(path: Point[], radius: number | number[], color: number, sides = 6) {
    this.sweep(
      path.map(([x, y, z], i) => {
        const r = typeof radius === 'number' ? radius : radius[i]
        return [x, y, z, r, r]
      }),
      color,
      sides,
      false,
    )
  }

  ring([x, y, z]: Point, r: number, wire: number, color: number, axis: 'x' | 'y' | 'z' = 'y', segments = 16) {
    const rows: Ring[] = []
    for (let i = 0; i < segments; i++) {
      const a = (tau * i) / segments
      const u = r * Math.cos(a),
        v = r * Math.sin(a)
      if (axis === 'x') rows.push([x, y + u, z + v, wire, wire])
      if (axis === 'y') rows.push([x + u, y, z + v, wire, wire])
      if (axis === 'z') rows.push([x + u, y + v, z, wire, wire])
    }
    this.sweep(rows, color, 6, true)
  }

  beam(a: Point, b: Point, width: number, height: number, color: number) {
    const d = new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a)).normalize()
    const u = new THREE.Vector3().crossVectors(Math.abs(d.y) > 0.999 ? right : up, d).normalize()
    const v = new THREE.Vector3().crossVectors(d, u)
    const corner = ([x, y, z]: Point, i: number, j: number): Point => [
      x + u.x * i + v.x * j,
      y + u.y * i + v.y * j,
      z + u.z * i + v.z * j,
    ]
    const w = width / 2,
      h = height / 2
    const corners = [a, b].flatMap(p => [
      corner(p, -w, -h),
      corner(p, w, -h),
      corner(p, w, h),
      corner(p, -w, h),
    ])
    this.panel(corners[0], corners[3], corners[2], corners[1], color)
    this.panel(corners[4], corners[5], corners[6], corners[7], color)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      this.panel(corners[i], corners[j], corners[j + 4], corners[i + 4], color, i === 0 ? 0.66 : 1)
    }
  }

  box([x, y, z]: Point, [w, h, length]: Point, color: number) {
    this.beam([x, y, z - length / 2], [x, y, z + length / 2], w, h, color)
  }

  geometry() {
    const geometry = new THREE.BufferGeometry()
    const uv = new Float32Array((this.positions.length / 3) * 2)
    for (let i = 0, j = 0; i < this.positions.length; i += 3) {
      const x = this.positions[i],
        y = this.positions[i + 1],
        z = this.positions[i + 2]
      uv[j++] = 0.61 * x + 0.42 * z + 0.09 * y
      uv[j++] = 0.7 * y - 0.19 * x + 0.28 * z
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3))
    geometry.setIndex(this.faces)
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    return geometry
  }
}

function weathering() {
  const n = 256,
    pixels = new Uint8ClampedArray(n * n * 4),
    rand = random(4371)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v =
        180 +
        31 * noise(x / 32, y / 32) +
        21 * noise(x / 6, y / 5) +
        14 * noise(x / 13, y / 1.7) +
        (rand() - 0.5) * 79
      const i = (x + y * n) * 4
      pixels[i] = pixels[i + 1] = pixels[i + 2] = v
      pixels[i + 3] = 255
    }
  const t = new THREE.DataTexture(new Uint8Array(pixels.buffer), n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = t.needsUpdate = true
  return t
}
const grain = weathering()
export const surface = new THREE.MeshStandardMaterial({
  map: grain,
  bumpMap: grain,
  bumpScale: 0.12,
  roughnessMap: grain,
  vertexColors: true,
  roughness: 1,
  metalness: 0.05,
  side: THREE.DoubleSide,
})

export function part(
  parent: THREE.Object3D,
  name: string,
  model: Model,
  pivot: Point = [0, 0, 0],
  material = surface,
) {
  const geometry = model.geometry().translate(-pivot[0], -pivot[1], -pivot[2])
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = name
  mesh.position.fromArray(pivot)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

export function tiers(close: THREE.Group, distant: Model, distance: number, fade = 0) {
  const root = new THREE.LOD()
  root.addLevel(close, 0)
  const far = new THREE.Group()
  part(far, 'distant', distant).castShadow = false
  root.addLevel(far, distance, 0.1)
  if (fade) root.addLevel(new THREE.Group(), fade, 0.06)
  return root
}
