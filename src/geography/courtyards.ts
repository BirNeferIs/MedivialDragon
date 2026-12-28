import * as T from 'three/webgpu'
import { Mason, PALE, ASH, type Finish } from '../architecture/geometry'
import { jar, rug } from '../architecture/village'
import { Model, type Point, surface } from '../life/model'
import { noise, random, smooth, clamp } from '../land'
import { quarters } from './plots'

// Twisted trunks fork into groups of silver-green leaves. Individual leaf
// normals and areas pick up the sky through the gaps in the crown.
function olive(near: boolean) {
  const m = new Model(),
    rand = random(1498)
  const y = [-0.26, 0.51, 1.18, 1.63, 2.05, 2.5, 3]
  const trunk: Point[] = y.map((h, i) => [0.11 * Math.sin(i * 1.52), h, -0.077 * i + 0.14 * Math.cos(i * 0.91)])
  m.tube(trunk, [0.42, 0.34, 0.25, 0.23, 0.2, 0.15, 0.11], 0x594032, 9)
  const colors = [0x788143, 0x525f39, 0x84945b, 0x73824f, 0x667543, 0x586248, 0x9d9c63]
  for (let i = 0; i < 10; i++) {
    const a = i * 2.39996
    const ext = 1.25 + rand() * 1.28
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const base = trunk[(i % 4) + 2]
    const end: Point = [ext * dx, 3.3 + rand() * 1.2 + 0.7 * (i % 2), ext * dz]
    m.tube(
      [base, [dx * 0.69, base[1] + 0.75, dz * 0.8], [dx * 1.17, end[1] - 0.8, dz * 1.2], end],
      [0.15, 0.13, 0.066, 0.026],
      0x5b4835,
      near ? 7 : 4,
    )
    for (let j = 0; j < 4; j++) {
      const b = a + j * 1.57 + rand() - 0.4
      const cx = end[0] + Math.cos(b) * 0.76,
        cz = end[2] + Math.sin(b) * 0.76,
        cy = end[1] + rand() * 0.69
      if (near) m.tube([end, [cx, cy, cz]], [0.05, 0.022], 0x68523b, 4)
      const count = near ? 28 : 7
      for (let k = 0; k < count; k++) {
        const v = k * 2.4 + rand() * 0.45
        const u = Math.cos(v),
          w = Math.sin(v),
          r = rand() * 0.76
        const x = cx + r * u,
          z = cz + r * w,
          h = cy + rand() * 0.97 - 0.5
        const l = near ? 0.4 + rand() * 0.6 : 0.95 + rand() * 0.5
        const width = l * (0.21 + rand() * 0.185)
        const tint = colors[Math.floor(rand() * colors.length)]
        const inc = 0.22 + rand() * 0.39
        const center = m.vertex([x, h - 0.26, z], tint, 0.46)
        const left = m.vertex(
          [x + u * l * 0.5 - w * width, h + inc * 0.55, z + w * l * 0.5 + u * width],
          tint,
          0.87,
        )
        const right = m.vertex(
          [x + u * l * 0.6 + w * width, h + inc * 0.5, z + w * l * 0.6 - u * width],
          tint,
          1,
        )
        const tip = m.vertex([x + u * l, h + inc, z + w * l], tint, 1.23)
        m.tri(center, left, right)
        m.tri(right, left, tip)
      }
    }
  }
  return m.geometry()
}
function trader(m: Mason, seed: number) {
  const rand = random(seed)
  rug(m, 0.08, 0.01, 0, 5.2, 3.6, seed % 2 ? 0xb24933 : 0x407575)
  const pot: Finish[] = [0xc57941, 0x9c543c, 0x39827f, 0xbb884d, 0xddac65]
  for (let i = 0; i < 6; i++)
    jar(m, -1.98 + i * 0.76, 0.04, (i % 2) - 0.82, 0.26 + rand() * 0.114, pot[Math.floor(rand() * 5)])
  // Woven baskets filled with red and yellow fruit.
  for (let j = 0; j < 4; j++) {
    const x = -1.5 + j
    m.lathe(
      x,
      0,
      1.06,
      [
        [0.26, 0.03],
        [0.44, 0.31],
        [0.44, 0.4],
        [0.36, 0.37],
      ],
      ['oak', 0xffd29a],
      12,
    )
    m.drum(x, 0.335, 1.06, 0.385, 0.095, 0xa9662f, 12)
    for (let i = 0; i < 12; i++) {
      const r = 0.29 * Math.sqrt(i / 12)
      m.drum(
        x + Math.cos(2.4 * i) * r,
        0.405 + (1 - i / 12) * 0.13,
        1.06 + Math.sin(2.4 * i) * r,
        0.102,
        0.14,
        [0xa73120, 0xdd9020, 0x8b9339, 0x8d3426][j],
        6,
        0.057,
      )
    }
  }
}
function cloth(m: Mason, seed: number) {
  const colors = [0xd88631, 0x866099, 0xb53226, 0x32736c, 0xbe762b]
  for (const x of [-4.05, 4.05]) {
    m.block(x, -0.2, 0, 0.17, 3.08, 0.17, 'oak')
    m.block(x, 0.02, 0, 0.48, 0.39, 0.52, 'ashlar', 0.13)
  }
  m.block(0, 2.61, 0, 8.6, 0.16, 0.16, 'oak')
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 2.49
    const h = 1.4 + 0.63 * Math.abs(Math.sin(seed + i))
    const paint: Finish = ['stripe', colors[(i + seed) % 5]]
    m.block(x, 2.69 - h, 0.034, 2.18, h, 0.18, paint)
    m.block(x, 2.76 - h, 0.039, 2.18, 0.27, 0.2, 'girih')
    m.block(x, 2.55, 0.035, 2.18, 0.1, 0.205, 'girih')
    for (let t = 0; t < 14; t++) m.block(x - 1 + t * 0.155, 2.52 - h, 0.11, 0.048, 0.17, 0.06, PALE)
  }
  for (let s = 0; s < 4; s++) {
    m.block(-2, 0.117 * s, 1.1, 2.95, 0.117, 1.3, ['stripe', colors[(s + seed) % 5]])
  }
  jar(m, 3.3, 0.01, 0.7, 0.37)
}
function trough(m: Mason) {
  m.block(0, -0.21, 0, 6.3, 0.86, 2.46, ASH, 0.15)
  m.block(0, 0.64, 0, 5.97, 0.09, 2.11, 0x366866)
  for (const s of [-1, 1]) {
    m.block(0, 0.56, s * 1.12, 6.16, 0.31, 0.24, PALE)
    m.block(s * 2.97, 0.56, 0, 0.23, 0.31, 2.1, PALE)
  }
}
function lattice(m: Mason, seed: number) {
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const x = 5.3 * s,
        z = 3 * t
      m.drum(x, -0.1, z, 0.38, 0.76, ASH, 8, 0.29)
      m.block(x, 0.65, z, 0.24, 2.6, 0.24, 'oak')
      m.block(x, 2.94, z, 0.51, 0.19, 0.45, 'oak')
    }
  for (const t of [-1, 1]) {
    m.block(0, 3.1, t * 3, 11.85, 0.2, 0.23, 'oak')
    for (const s of [-1, 1]) m.beam(5.3 * s, 2, 4.3 * s, 3.18, t * 3, 0.19, 0.18, 'oak')
  }
  for (let i = 0; i < 15; i++) m.block(-5.6 + i * 0.8, 3.3, 0, 0.25, 0.14, 7.5, 'oak')
  for (let i = 0; i < 4; i++)
    m.block(-4.44 + 2.96 * i, 3.445, 0, 2.94, 0.055, 7.41, ['stripe', i % 2 ? 0xc57c39 : 0xa03826])
  trader(m, seed)
  m.at(-3.8, 0, 0, 0.05, () => {
    for (const z of [-1, 0, 1]) jar(m, 0, 0.01, z, 0.38)
  })
  m.block(3.94, 0.025, 0, 1.23, 0.51, 4.4, 'oak')
  for (let i = 0; i < 4; i++)
    m.block(3.94, 0.535 + 0.12 * i, 0, 1.24, 0.119, 3.4, ['stripe', i % 2 ? 0x9a3327 : 0x307a73])
}

// A worn east-west bazaar track links the two rows of doorways. The mask
// stops before the edge of the surveyed level pad. It receives real shadows.
function lane() {
  const n = 512,
    pixels = new Uint8Array(n * n * 4),
    rng = random(9081)
  const dark = new T.Color(0x715236),
    turf = new T.Color(0x71733d),
    ochre = new T.Color(0xbc9353),
    mix = new T.Color()
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = (i / n - 0.5) * 148,
        z = (0.5 - j / n) * 122
      const coarse = noise(x * 0.07, z * 0.07),
        speckle = noise(x * 0.52, z * 0.53)
      const a = z - 11 + Math.sin(x * 0.083) * 2.6 + Math.sin(x * 0.13) * 0.57
      const b = x + 3 * Math.sin(z * 0.081) + 5
      const distance = Math.min(Math.abs(a), Math.abs(b), Math.abs(b + 37), Math.abs(b - 43))
      const path = 1 - smooth(1.3, 6.9, distance + coarse * 2.4 + speckle * 0.52)
      const verge = 1 - smooth(15, 29, Math.hypot(x + 38, z + 7) + 8 * speckle)
      const rut = Math.abs(Math.abs(a) - 1.14 + speckle * 0.29)
      const wear = (1 - smooth(0.04, 0.5, rut)) * clamp(0.28 + speckle * 0.18 + 0.16 * coarse)
      const border = 1 - smooth(0.81, 1, Math.max(Math.abs(x) / 74, Math.abs(z) / 61))
      mix
        .copy(ochre)
        .lerp(turf, clamp(verge * 0.84 + (coarse + 0.2) * 0.38))
        .lerp(dark, clamp(wear + path * 0.37))
      mix.multiplyScalar(0.97 + 0.26 * coarse + 0.21 * speckle + 0.44 * (rng() - 0.5))
      const k = (i + j * n) * 4
      pixels[k] = Math.min(255, mix.r * 255)
      pixels[k + 1] = Math.min(255, mix.g * 255)
      pixels[k + 2] = Math.min(255, mix.b * 255)
      // The transparent road cut has to match the opening in the terrain.
      const court = smooth(0, 1.8, Math.max(Math.abs(x - 44) - 5.9, Math.abs(z + 34) - 7.8))
      pixels[k + 3] =
        255 * court * border * clamp(0.25 + coarse * 0.25 + speckle * 0.25 + path * 0.54 + verge * 0.22 + wear)
    }
  const map = new T.DataTexture(pixels, n, n)
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return new T.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetUnits: -2,
    polygonOffsetFactor: -1,
  })
}

let low: T.BufferGeometry | undefined,
  high: T.BufferGeometry | undefined,
  roadMaterial: T.MeshStandardMaterial | undefined
const marketMeshes: T.Mesh[] = []
export class Courtyards {
  readonly root = new T.Group()
  private parts: { group: T.Group; trees: T.InstancedMesh; goods: T.Mesh; track: T.Mesh }[] = []
  private low = (low ??= olive(false))
  private high = (high ??= olive(true))
  constructor() {
    const road = (roadMaterial ??= lane()),
      pad = new T.PlaneGeometry(148, 122).rotateX(-Math.PI / 2)
    quarters.forEach((q, i) => {
      const group = new T.Group()
      group.position.set(q.x, q.y, q.z)
      group.name = 'Kənd meydanı ' + (i + 1)
      const m = new Mason(0),
        o = new T.Object3D()
      const trees = new T.InstancedMesh(this.high, surface, q.lots.filter(p => p.type === 'tree').length)
      trees.name = 'Zeytun bağı'
      let count = 0
      for (const [j, p] of q.lots.entries()) {
        const u = p.x - q.x,
          v = p.z - q.z,
          seed = (i + 1) * 119 + j
        if (marketMeshes[i] && p.type !== 'tree') continue
        m.at(u, 0, v, p.angle, () => {
          if (p.type === 'tree') {
            const s = p.scale
            m.drum(0, -0.18, 0, s * 0.96, s * 0.64, ASH, 10, s * 0.9)
            m.drum(0, 0.45 * s - 0.18, 0, s * 0.98, s * 0.11, PALE, 10)
            m.drum(0, 0.56 * s - 0.18, 0, s * 0.81, 0.03, 0x625436, 10)
            o.position.set(u, 0, v)
            o.scale.setScalar(s)
            o.rotation.y = p.angle
            o.updateMatrix()
            trees.setMatrixAt(count++, o.matrix)
          } else if (p.type === 'pergola') lattice(m, seed)
          else if (p.type === 'trough') trough(m)
          else if (p.type === 'textiles') cloth(m, seed)
          else trader(m, seed)
        })
      }
      trees.castShadow = trees.receiveShadow = true
      const goods = (marketMeshes[i] ??= m.mesh('Karvan bazarı')).clone()
      const track = new T.Mesh(pad, road)
      track.name = 'Araba izi'
      track.position.y = 0.045
      track.receiveShadow = true
      group.add(trees, goods, track)
      this.parts.push({ group, goods, trees, track })
      this.root.add(group)
    })
  }
  update(eye: T.Vector3, q: number) {
    for (const { group, goods, trees, track } of this.parts) {
      const d = group.position.distanceToSquared(eye)
      group.visible = d < (770 + q * 160) ** 2
      if (!group.visible) continue
      goods.visible = d < (238 + q * 100) ** 2
      track.visible = d < 770 ** 2
      trees.geometry = q > 0 && d < (137 + q * 69) ** 2 ? this.high : this.low
      trees.castShadow = q > 0 && d < 380 ** 2
    }
  }
}
