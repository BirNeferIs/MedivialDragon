import * as T from 'three/webgpu'
import { biome } from './biome'
import { grainUV } from './grain'
import {
  HALF,
  landscape,
  RES,
  STEP,
  noise,
  random,
  saltDistance,
  saltLakes,
  smooth,
  volcanoes,
  type Heightfield,
} from '../land'

// Continue the continent past the playable west edge. The shared column uses
// precisely the last in-bounds heights so the aerial map has no water seam.
export function mainland(land: Heightfield, material: T.Material) {
  const g = new T.BufferGeometry()
  const pos: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    index: number[] = []
  const tint = new T.Color()
  const normals: number[] = []
  const count = 137,
    border = 76,
    stride = count + border + 1
  const spacing = (i: number) => i * STEP + 0.082 * i * i + 0.12 * Math.max(0, i - 108) ** 3
  // Extra rows continue the Sumqayit coast up past the north-west corner.
  for (let j = -count; j <= RES + count; j++) {
    const z = j < 0 ? -HALF - spacing(-j) : j > RES ? HALF + spacing(j - RES) : j * STEP - HALF
    for (let i = -count; i <= border; i++) {
      const x = i < 0 ? -HALF - spacing(-i) : i * STEP - HALF
      const dx = Math.max(0, -HALF - x),
        dz = Math.max(0, Math.abs(z) - HALF)
      if (i >= 0 && j >= 0 && j <= RES) {
        pos.push(x, land.ground(x, z), z)
        grainUV(x, z, uv)
        continue
      }
      const n = noise(x * 0.0035, z * 0.0035),
        rock = noise(x * 0.0065 + 1.7 * n, z * 0.008 + 2.2 * n)
      const north = -1901 - 0.26 * Math.max(0, -z - 2050) + n * 55 + rock * 21
      const south = -2030 - 0.55 * Math.max(0, z - 1930) + n * 55 + rock * 65
      const shoreline = (z < 0 ? north : south) + smooth(1700, 950, Math.abs(z)) * 490
      const lode = noise(x * 0.0042 + n, z * 0.005 + 1.4 * n) + rock * 0.22
      const slope = 1 - Math.sqrt(0.014 + lode * lode)
      const ridge =
        26 +
        smooth(-75, 310, shoreline - x) *
          (59 + 85 * slope + 41 * n + 17 * rock + noise(x * 0.014 + n, z * 0.011 + rock) * 6)
      const h = -44 + smooth(-72, 43, shoreline - x) * (ridge + 44)
      const w = smooth(0, 235, dz) + smooth(1530, 2010, dx) * (1 - smooth(0, 235, dz))
      const base = w >= 1 ? h : landscape(x, Math.max(-HALF, Math.min(HALF, z)))
      const y = base + (h - base) * w
      pos.push(x, y, z)
      grainUV(x, z, uv)
      if (i < border && j < RES + count && (i < 0 || j < 0 || j >= RES)) {
        const a = (j + count) * stride + i + count,
          b = a + stride
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
  }
  // Derive shading from the same slope on both sides of every shared edge.
  for (let j = -count; j <= RES + count; j++) {
    for (let i = -count; i <= border; i++) {
      const k = ((j + count) * stride + i + count) * 3
      const x = pos[k],
        y = pos[k + 1],
        z = pos[k + 2]
      let dx: number, dz: number
      if (i >= 0 && j >= 0 && j <= RES) {
        dx = (land.ground(x - STEP, z) - land.ground(x + STEP, z)) / (2 * STEP)
        dz = (land.ground(x, z - STEP) - land.ground(x, z + STEP)) / (2 * STEP)
      } else {
        const a = i === -count ? k : k - 3,
          b = i === border ? k : k + 3
        const c = j === -count ? k : k - 3 * stride,
          d = j === RES + count ? k : k + 3 * stride
        dx = (pos[a + 1] - pos[b + 1]) / (pos[b] - pos[a])
        dz = (pos[c + 1] - pos[d + 1]) / (pos[d + 2] - pos[c + 2])
      }
      const slope = Math.hypot(dx, dz),
        len = Math.sqrt(1 + slope * slope)
      biome(x, z, y, slope, tint, dz / len)
      normals.push(dx / len, 1 / len, dz / len)
      colors.push(tint.r, tint.g, tint.b)
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setIndex(index)
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Qərb silsiləsi'
  mesh.receiveShadow = true
  return mesh
}

function saltRidges(land: Heightfield) {
  const rand = random(4309)
  const salt = new T.InstancedMesh(
    new T.DodecahedronGeometry(1, 0),
    new T.MeshStandardMaterial({ roughness: 0.52, metalness: 0.035 }),
    2500,
  )
  salt.name = 'Duz layları'
  const obj = new T.Object3D(),
    c = new T.Color(),
    rose = new T.Color(0xd5878e)
  let n = 0
  for (const [cx, cz, rx, rz, angle] of saltLakes) {
    const cos = Math.cos(angle),
      sin = Math.sin(angle)
    for (let i = 0; i < 3200 && n < salt.instanceMatrix.count; i++) {
      const a = rand() * 6.283,
        ex = Math.cos(a) * rx,
        ez = Math.sin(a) * rz
      const x = cx + ex * cos - ez * sin + (rand() - 0.5) * 32,
        z = cz + ex * sin + ez * cos + (rand() - 0.5) * 31
      const rim = saltDistance(x, z)
      if (rim < 0.25 || rim > 12) continue
      const h = land.ground(x, z)
      if (h < 0 || h > 6) continue
      const size = 0.18 + 1.6 * rand() ** 3
      obj.position.set(x, h - 0.053, z)
      obj.rotation.set(rand() * 0.22, rand() * Math.PI, rand() * 0.23)
      obj.scale.set(size, size * (0.18 + rand() * 0.22), size * (0.65 + rand() * 0.38))
      obj.updateMatrix()
      salt.setMatrixAt(n, obj.matrix)
      salt.setColorAt(
        n++,
        c
          .setHex(0xfff9ed)
          .lerp(rose, rand() * 0.42)
          .multiplyScalar(0.83 + 0.36 * rand()),
      )
    }
  }
  salt.count = n
  salt.receiveShadow = true
  return salt
}

export class Basins {
  readonly root = new T.Group()
  private readonly bubbles: T.InstancedMesh
  private readonly rings: T.InstancedMesh
  private readonly crystal: T.InstancedMesh
  private readonly obj = new T.Object3D()
  private readonly vents: { x: number; y: number; z: number; rate: number; phase: number; r: number }[] = []
  constructor(land: Heightfield) {
    this.crystal = saltRidges(land)
    const mud = new T.MeshStandardMaterial({ color: 0x5e5048, roughness: 0.23, metalness: 0.08 })
    const pools = new T.InstancedMesh(new T.CircleGeometry(1, 52), mud, volcanoes.length)
    pools.name = 'Palçıq gözcükləri'
    const obj = this.obj,
      rand = random(11746)
    for (const [i, [x, z, y, , basin]] of volcanoes.entries()) {
      obj.position.set(x, y + 0.31, z)
      obj.rotation.set(-Math.PI / 2, 0, 0)
      obj.scale.setScalar(basin * 0.74)
      obj.updateMatrix()
      pools.setMatrixAt(i, obj.matrix)
      for (let j = 0; j < 14; j++) {
        const a = rand() * Math.PI * 2,
          rad = Math.sqrt(rand()) * basin * 0.41
        this.vents.push({
          x: x + Math.sin(a) * rad,
          z: z + Math.cos(a) * rad,
          y: y + 0.31,
          rate: 0.4 + rand() * 0.47,
          phase: rand(),
          r: 0.2 + rand() ** 2 * 0.72,
        })
      }
    }
    this.bubbles = new T.InstancedMesh(new T.SphereGeometry(1, 10, 7), mud, this.vents.length * 3)
    this.bubbles.name = 'Qaynayan palçıq'
    this.rings = new T.InstancedMesh(
      new T.TorusGeometry(1, 0.068, 4, 22),
      new T.MeshStandardMaterial({ color: 0x82736a, roughness: 0.38 }),
      this.vents.length,
    )
    this.rings.name = 'Palçıq dalğaları'
    this.rings.frustumCulled = this.bubbles.frustumCulled = false
    this.root.add(this.crystal, pools, this.rings, this.bubbles)
  }
  update(t: number, quality: number, eye: T.Vector3) {
    this.crystal.visible = eye.x < 400 && eye.z < 590 && eye.y < 1400
    const visible = eye.y < 1100 && eye.x < -420 && eye.z > -100
    this.bubbles.visible = visible
    this.rings.visible = visible
    if (!visible) return
    const o = this.obj
    let nb = 0,
      nr = 0
    for (let i = 0; i < this.vents.length; i++) {
      const { x, y, z, rate, phase, r } = this.vents[i]
      const p = (t * rate + phase) % 1
      if (p < 0.54) {
        const rise = smooth(0.02, 0.54, p)
        o.position.set(x, y - 0.18 * r, z)
        o.rotation.set(0, 0, 0)
        o.scale.set(r * (0.34 + rise * 0.66), r * (0.2 + rise * 0.94), r * (0.46 + rise * 0.54))
        o.updateMatrix()
        this.bubbles.setMatrixAt(nb++, o.matrix)
      } else {
        const u = (p - 0.54) / 0.46
        o.position.set(x, y + 0.038, z)
        o.rotation.set(-Math.PI / 2, 0, 0)
        o.scale.set(r * (1 + u * 3.05), r * (1 + u * 3.05), Math.max(0.023, (1 - u) * 0.68))
        o.updateMatrix()
        this.rings.setMatrixAt(nr++, o.matrix)
        const dt = (p - 0.54) / rate
        for (let j = 0; j < (quality ? 3 : 1); j++) {
          const angle = 7 * i + j * 2.09,
            speed = (2.4 + 1.1 * j) * r
          const height = (3.6 + 0.49 * j) * dt - 5.6 * dt * dt
          if (height < -0.15) continue
          o.position.set(
            x + speed * Math.cos(angle) * dt,
            y + r * (0.44 + height),
            z + speed * Math.sin(angle) * dt,
          )
          o.scale.setScalar(r * (0.14 + 0.065 * j) * (1 - 0.77 * u))
          o.updateMatrix()
          this.bubbles.setMatrixAt(nb++, o.matrix)
        }
      }
    }
    this.rings.count = nr
    this.bubbles.count = nb
    this.rings.instanceMatrix.needsUpdate = this.bubbles.instanceMatrix.needsUpdate = true
  }
}
