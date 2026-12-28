import * as T from 'three/webgpu'
import { clamp, noise, random, smooth, STEP, HALF } from '../land'
import type { Surface } from '../effects-api'

/** Crack distance from the nearest pair of cell centres. */
function fracture(u: number, v: number) {
  const x0 = Math.floor(u),
    y0 = Math.floor(v)
  let d1 = Infinity,
    d2 = Infinity
  for (let x = x0 - 1; x <= x0 + 1; x++)
    for (let y = y0 - 1; y <= y0 + 1; y++) {
      const px = x + 0.5 + 0.44 * noise(x + 78, y + 98)
      const py = y + 0.5 + 0.43 * noise(x + 9, y + 3)
      const d = (u - px) ** 2 + (v - py) ** 2
      if (d < d1) {
        d2 = d1
        d1 = d
      } else if (d < d2) d2 = d
    }
  return Math.sqrt(d2) - Math.sqrt(d1)
}

/** One packed PBR colour/height atlas for the four reactions. */
function makeMaps() {
  const n = 256
  const rgba = new Uint8Array(n * n * 4)
  const fissure = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = ((x + 0.5) * 2) / n - 1,
        v = ((y + 0.5) * 2) / n - 1
      const a = noise(3 * u + 32, 3 * v + 71)
      const b = noise(8 * u + 0.7 * a, 8 * v - 0.5 * a)
      const c = noise(45 * u, 45 * v)
      const r = Math.hypot(u, v)
      const rad = r + 0.1 * a + 0.05 * b + 0.02 * c
      const edge = 1 - smooth(0.0, 0.098, Math.abs(rad - 0.87))
      const crack = fracture(u * 4 + 0.22 * b + 0.05 * c, v * 4 - 0.12 * a + 0.03 * c)
      const seam = smooth(0.055, 0, crack)
      const halo = smooth(0.18, 0, crack)
      const texture = clamp(0.65 + 0.21 * a + 0.1 * b + 0.06 * c + 0.27 * edge + 0.27 * seam)
      const heat = clamp((seam * 0.93 + halo * 0.11) * (0.75 + b * 0.55 + c * 0.15) + edge * 0.17)
      const i = 4 * (x + y * n)
      const alpha = clamp(smooth(0.936, 0.87, rad) * smooth(0.99, 0.935, r))
      rgba.set([texture * 255, texture * 255, texture * 255, alpha * 255], i)
      fissure.set([heat * 255, heat * 255, heat * 255, 255], i)
    }
  const tex = (data: Uint8Array) => {
    const t = new T.DataTexture(data, n, n)
    t.generateMipmaps = true
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    t.anisotropy = 4
    t.needsUpdate = true
    return t
  }
  return { map: tex(rgba), emissiveMap: tex(fissure) }
}

export class Patches {
  private readonly materials: Record<Surface, T.MeshStandardMaterial>
  private readonly shards = new T.ConeGeometry(0.3, 1, 5).translate(0, 0.5, 0)
  private readonly shardMaterial = new T.MeshStandardMaterial({
    color: 0xb4eaff,
    emissive: 0x306dab,
    emissiveIntensity: 0.66,
    roughness: 0.17,
    metalness: 0.13,
  })
  private readonly patches = new Set<T.Group>()
  constructor(
    private ground: (x: number, z: number) => number,
    private root: T.Group,
  ) {
    const properties = makeMaps()
    const surface = (color: number, light: number, intensity: number, metal: number, rough: number) =>
      new T.MeshStandardMaterial({
        ...properties,
        bumpMap: properties.map,
        bumpScale: 0.18,
        alphaTest: 0.39,
        color,
        emissive: light,
        emissiveIntensity: intensity,
        roughness: rough,
        metalness: metal,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    this.materials = {
      glass: surface(0x302534, 0xff4f0a, 2.6, 0.64, 0.12),
      ice: surface(0x91dbff, 0x82e6ff, 1.69, 0.18, 0.18),
      frozen: surface(0xaecee4, 0x74c4ff, 0.86, 0.15, 0.33),
      ash: surface(0x382d27, 0xdb3c0c, 0.14, 0.03, 0.96),
    }
  }
  patch(kind: Surface, at: T.Vector3, radius: number) {
    const p = new T.Group()
    p.name = 'FX · ' + kind
    p.position.copy(at)
    const g = new T.BufferGeometry(),
      coords: number[] = [],
      uvs: number[] = [],
      indices: number[] = []
    // Anchor every vertex to the original terrain cell and match its diagonal.
    // A cropped texture, rather than an offset circle, hugs cliffs without z-fighting.
    const flat = kind === 'ice'
    const i0 = Math.floor((at.x - radius + HALF) / STEP),
      j0 = Math.floor((at.z - radius + HALF) / STEP)
    const i1 = Math.ceil((at.x + radius + HALF) / STEP),
      j1 = Math.ceil((at.z + radius + HALF) / STEP)
    const cols = i1 - i0 + 1
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = i * STEP - HALF,
          z = j * STEP - HALF
        const y = flat ? 0.08 : this.ground(x, z) + 0.053
        coords.push(x - at.x, y - at.y, z - at.z)
        uvs.push((x - at.x) / (radius * 2) + 0.5, (z - at.z) / (radius * 2) + 0.5)
        if (j < j1 && i < i1) {
          const k = i - i0 + (j - j0) * cols
          indices.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1)
        }
      }
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    g.setIndex(indices)
    g.computeVertexNormals()
    const plate = new T.Mesh(g, this.materials[kind])
    plate.receiveShadow = true
    p.add(plate)
    if (flat || kind === 'frozen') {
      const count = Math.min(55, Math.max(6, Math.floor(radius * 2.13)))
      const pieces = new T.InstancedMesh(this.shards, this.shardMaterial, count)
      const rng = random(Math.floor(at.x * 1254 + at.z * 71))
      const obj = new T.Object3D()
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2
        const s = radius * (0.74 + rng() * 0.12)
        const x = Math.sin(a) * s,
          z = Math.cos(a) * s
        const y = flat ? 0 : this.ground(x + at.x, z + at.z)
        const h = (0.25 + rng() ** 2) * Math.min(2.8, radius * 0.21)
        obj.position.set(x, y - at.y - 0.07, z)
        obj.rotation.set(0.32 * Math.cos(a), rng() * 6, -0.32 * Math.sin(a))
        obj.scale.set(h * 0.82, h, h * 0.73)
        obj.updateMatrix()
        pieces.setMatrixAt(i, obj.matrix)
      }
      p.add(pieces)
    }
    this.root.add(p)
    this.patches.add(p)
    return p
  }
  remove(p: T.Group) {
    if (!this.patches.delete(p)) return
    p.removeFromParent()
    for (const child of p.children) {
      if (child instanceof T.InstancedMesh) child.dispose()
      else if (child instanceof T.Mesh) child.geometry.dispose()
    }
    p.clear()
  }
}
