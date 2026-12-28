import * as T from 'three/webgpu'
import {
  attribute,
  mix,
  normalView,
  output,
  positionLocal,
  positionViewDirection,
  texture,
  uniform,
  vec3,
  vec4,
} from 'three/tsl'
import type { Sprites } from './sprites'
import type { PlanarReflection } from '../geography/planar'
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
  const n = 384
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
      const d = noise(112 * u + 16 * b, 111 * v + 10 * a)
      const vein = smooth(0.038, 0, fracture(u * 11 + 0.51 * b + 0.076 * d, v * 11 + 0.33 * a + 0.13 * c))
      const molten = smooth(0.87, 0.67, rad)
      const brittle = smooth(-0.62, 0.55, b + 0.36 * c + 0.27 * d)
      const grain = clamp(
        0.53 + 0.19 * a + 0.15 * b + 0.075 * c + 0.09 * d + 0.31 * edge + 0.25 * seam + 0.13 * vein,
      )
      const heat = clamp(
        (seam * 0.89 + halo * 0.16 + vein * 0.34 * brittle + edge * 0.16) *
          (0.63 + b * 0.51 + c * 0.18 + d * 0.16),
      )
      const roughness = clamp(0.13 + 0.52 * (1 - molten) + 0.17 * grain + 0.28 * seam + 0.19 * c + 0.11 * d)
      const crystal = clamp(heat + 0.34 * vein + 0.24 * edge)
      const char = clamp(molten * heat + 0.23 * smooth(0.68, 0.94, d) * brittle + 0.12 * grain * molten)
      const i = 4 * (x + y * n)
      const alpha = clamp(smooth(0.936, 0.87, rad) * smooth(0.99, 0.935, r))
      rgba.set([grain * 255, grain * 255, grain * 255, alpha * 255], i)
      fissure.set([char * 255, roughness * 255, crystal * 255, molten * 255], i)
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
  // Keep the wall of a floating ice plate just inside the opacity contour.
  const rim = new Float32Array(144)
  for (let i = 0; i < rim.length; i++) {
    const a = (i * 2 * Math.PI) / rim.length
    for (let r = 0.995; r > 0.5; r -= 1 / n) {
      const x = Math.floor((1 + Math.cos(a) * r) * n * 0.5)
      const y = Math.floor((1 + Math.sin(a) * r) * n * 0.5)
      if (rgba[(x + y * n) * 4 + 3] >= 126) {
        rim[i] = r - 0.006
        break
      }
    }
  }
  return { map: tex(rgba), masks: tex(fissure), rim }
}

/** Three irregularly terminated hexagonal prisms per instanced ice tuft. */
function crystalCluster() {
  const coords: number[] = []
  const indices: number[] = []
  for (const stem of [0, -1, 1]) {
    const base = coords.length / 3
    const h = stem === 0 ? 1 : stem < 0 ? 0.56 : 0.43
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < 6; j++) {
        const a = (j * Math.PI) / 3 + stem * 0.63
        const r = h * (row ? 0.134 : 0.19) * (1 + 0.13 * Math.sin(a * 3 + 1))
        const y = row ? h * (0.72 + 0.047 * Math.cos(a)) : -0.056
        coords.push(Math.cos(a) * r + stem * (0.12 + 0.39 * y), y, Math.sin(a) * r - 0.13 * y)
        const b = base + j,
          n = base + ((j + 1) % 6)
        if (!row) indices.push(b, b + 6, n, n, b + 6, n + 6, b + 6, base + 12, n + 6)
      }
    coords.push(0.024 + stem * (0.12 + 0.4 * h), h, -0.12 * h)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  g.setIndex(indices)
  const result = g.toNonIndexed()
  result.computeVertexNormals()
  return result
}

export const iceLevel = 0.19
let atlas: ReturnType<typeof makeMaps> | undefined
type Scorch = { at: T.Vector3; radius: number; born: number; ash: boolean }
export class Patches {
  private readonly materials: Record<Surface, T.MeshStandardNodeMaterial>
  private readonly shards = crystalCluster()
  private readonly crystalPool: T.InstancedMesh[] = []
  private readonly shardMaterial = new T.MeshStandardNodeMaterial({
    roughness: 0.115,
    metalness: 0.16,
  })
  private readonly wallMaterial = new T.MeshStandardMaterial({
    color: 0x5cb6da,
    emissive: 0x184567,
    roughness: 0.23,
    flatShading: true,
    side: T.DoubleSide,
  })
  private readonly rim: Float32Array
  private readonly clock = uniform(0)
  private readonly smoulder = new Map<T.Group, Scorch>()
  private readonly patches = new Set<T.Group>()
  constructor(
    private ground: (x: number, z: number) => number,
    private root: T.Group,
    mirror?: PlanarReflection,
  ) {
    const { map, masks, rim } = (atlas ??= makeMaps())
    this.rim = rim
    const mask = texture(masks)
    const glint = normalView.dot(positionViewDirection).abs().oneMinus().pow(2.3)
    const tip = positionLocal.y.clamp()
    this.shardMaterial.colorNode = mix(vec3(0.025, 0.19, 0.39), vec3(0.7, 1, 1), tip)
    this.shardMaterial.emissiveNode = vec3(0.18, 0.69, 1.32).mul(glint.mul(1.45).add(tip.mul(0.33)))
    const surface = (color: number, metal: number, rough: number) =>
      new T.MeshStandardNodeMaterial({
        map,
        bumpMap: map,
        bumpScale: 0.13,
        alphaTest: 0.39,
        color,
        roughness: rough,
        metalness: metal,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      })
    const glass = surface(0x362527, 0.39, 0.19)
    const ash = surface(0x39322b, 0.02, 0.96)
    const ice = surface(0x86cfec, 0.14, 0.15)
    const frozen = surface(0xb4d5e3, 0.08, 0.36)
    const elapsed = this.clock.sub(attribute('ignition', 'float')).max(0)
    const cooling = elapsed.mul(-0.124).exp().mul(0.91).add(0.09)
    const flicker = elapsed.mul(9.8).add(mask.b.mul(18)).sin().mul(0.14).add(1)
    const coals = mask.r.mul(cooling).mul(flicker)
    glass.roughnessNode = mask.g
    glass.emissiveNode = mix(vec3(2.96, 0.082, 0.005), vec3(4.8, 1.74, 0.08), mask.r.pow(3)).mul(coals)
    ash.emissiveNode = vec3(1.42, 0.121, 0.005).mul(coals.pow(1.52))
    ice.roughnessNode = mask.g.mul(0.42).add(0.064)
    ice.emissiveNode = vec3(0.39, 0.86, 1.36).mul(mask.b.mul(1.19).add(glint.mul(0.25)))
    if (mirror) {
      // The level interior of a floating plate reflects the undistorted
      // capture. Fractures and the rough frost rim scatter it away.
      const planar = mirror.sample(ice)
      const clear = mask.a.mul(mask.g.oneMinus().sqrt()).mul(mask.b.oneMinus())
      const reflectance = glint.mul(0.83).add(0.12).mul(clear).mul(planar.a)
      ice.outputNode = vec4(mix(output.rgb, planar.rgb, reflectance), output.a)
    }
    frozen.emissiveNode = vec3(0.16, 0.52, 0.94).mul(mask.b)
    this.materials = { glass, ice, frozen, ash }
  }

  update(dt: number, eye: T.Vector3, quality: number, wind: number, smoke: Sprites, embers: Sprites) {
    this.clock.value += dt
    const count = [3, 4, 6, 7, 9][quality]
    for (const [node, { at, radius, born, ash }] of this.smoulder) {
      const age = this.clock.value - born
      const heat = clamp(1 - age / (ash ? 15 : 11))
      if (heat <= 0) {
        this.smoulder.delete(node)
        continue
      }
      if (at.distanceToSquared(eye) > 372 ** 2) continue
      for (let i = 0; i < count; i++) {
        const a = at.x * 0.47 + at.z * 0.162 + i * 2.4
        const d = radius * (0.39 + 0.28 * Math.sin(i * 4.71 + at.z))
        const x = at.x + d * Math.sin(a),
          z = at.z + d * Math.cos(a)
        const u = (age * (0.29 + (i % 3) * 0.049) + i * 0.618) % 1
        const h = this.ground(x, z) + 0.12
        const s = radius * (0.13 + u * 0.39)
        const drift = radius * (0.43 + 0.56 * wind) * u * u
        smoke.push(
          x,
          h + radius * u * 0.59,
          z + drift,
          s,
          s * 1.23,
          a + u,
          0.085,
          0.075,
          0.061,
          heat * (1 - u) * 0.39,
        )
        if (!ash)
          embers.push(x, h + u * s * 0.61, z + drift * 0.43, 0.106, 0.23, 0.17, 4, 0.71, 0.021, heat * (1 - u))
      }
    }
  }

  private iceWall(radius: number, angle: number, height: number) {
    const ring = new T.BufferGeometry()
    const verts: number[] = [],
      indices: number[] = []
    for (let i = 0; i < this.rim.length; i++) {
      const a = (i * 2 * Math.PI) / this.rim.length - angle
      const x = Math.cos(a) * radius * this.rim[i],
        z = Math.sin(a) * radius * this.rim[i]
      verts.push(x, iceLevel - height, z, x * 0.996, -0.29 - height, z * 0.996)
      const k = i * 2,
        next = (k + 2) % (this.rim.length * 2)
      indices.push(k, k + 1, next, next, k + 1, next + 1)
    }
    ring.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
    ring.setIndex(indices)
    ring.computeVertexNormals()
    return new T.Mesh(ring, this.wallMaterial)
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
    const rng = random(Math.floor(at.x * 1254 + at.z * 71))
    const angle = rng() * Math.PI * 2,
      cos = Math.cos(angle),
      sin = Math.sin(angle)
    const i0 = Math.floor((at.x - radius + HALF) / STEP),
      j0 = Math.floor((at.z - radius + HALF) / STEP)
    const i1 = Math.ceil((at.x + radius + HALF) / STEP),
      j1 = Math.ceil((at.z + radius + HALF) / STEP)
    const cols = i1 - i0 + 1
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const x = i * STEP - HALF,
          z = j * STEP - HALF
        const y = flat ? iceLevel : this.ground(x, z) + 0.053
        coords.push(x - at.x, y - at.y, z - at.z)
        const dx = (x - at.x) / (radius * 2),
          dz = (z - at.z) / (radius * 2)
        uvs.push(dx * cos - dz * sin + 0.5, dx * sin + dz * cos + 0.5)
        if (j < j1 && i < i1) {
          const k = i - i0 + (j - j0) * cols
          indices.push(k, k + cols, k + 1, k + 1, k + cols, k + cols + 1)
        }
      }
    g.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    if (kind === 'glass' || kind === 'ash') {
      const born = this.clock.value
      g.setAttribute(
        'ignition',
        new T.Float32BufferAttribute(new Float32Array(coords.length / 3).fill(born), 1),
      )
      this.smoulder.set(p, { at: p.position, radius, born, ash: kind === 'ash' })
    }
    g.setIndex(indices)
    g.computeVertexNormals()
    const plate = new T.Mesh(g, this.materials[kind])
    plate.receiveShadow = true
    p.add(plate)
    if (flat) p.add(this.iceWall(radius, angle, at.y))
    if (flat || kind === 'frozen') {
      // Reuse the instanced draws created at warm-up so a newly frozen
      // surface never has to recompile the last released crystal pipeline.
      const capacity = 55
      const count = Math.min(capacity, Math.max(6, Math.floor(radius * 2.13)))
      const pieces = this.crystalPool.pop() ?? new T.InstancedMesh(this.shards, this.shardMaterial, capacity)
      pieces.count = count
      pieces.frustumCulled = true
      pieces.boundingSphere = pieces.boundingBox = null
      const obj = new T.Object3D()
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2
        // Keep each cluster rooted inside the rotated, scalloped alpha contour.
        const turn = (Math.PI / 2 - a + angle) / (2 * Math.PI)
        const index = Math.round((turn + 1) * this.rim.length) % this.rim.length
        const s = radius * Math.min(0.74 + rng() * 0.12, this.rim[index] - 0.065)
        const x = Math.sin(a) * s,
          z = Math.cos(a) * s
        const y = flat ? iceLevel : this.ground(x + at.x, z + at.z)
        const h = (0.23 + rng() ** 2) * Math.min(3.65, radius * 0.263)
        obj.position.set(x, y - at.y - 0.07, z)
        obj.rotation.set(0.32 * Math.cos(a), rng() * 6, -0.32 * Math.sin(a))
        obj.scale.set(h * 1.08, h, h * 0.87)
        obj.updateMatrix()
        pieces.setMatrixAt(i, obj.matrix)
      }
      pieces.instanceMatrix.needsUpdate = true
      p.add(pieces)
    }
    this.root.add(p)
    this.patches.add(p)
    return p
  }
  remove(p: T.Group) {
    if (!this.patches.delete(p)) return
    this.smoulder.delete(p)
    p.removeFromParent()
    for (const child of p.children) {
      if (child instanceof T.InstancedMesh && child.geometry === this.shards && this.crystalPool.length < 6)
        this.crystalPool.push(child)
      else if (child instanceof T.InstancedMesh) child.dispose()
      else if (child instanceof T.Mesh) child.geometry.dispose()
    }
    p.clear()
  }
}
