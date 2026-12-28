import * as T from 'three/webgpu'
import type { Collision } from '../flight'
import { fleet, random, sites, smooth, spawn, type Heightfield } from '../land'
import { seabird } from './seabird'

const tau = Math.PI * 2
const shapes = [seabird(false), seabird(true)]
const plumage = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, side: T.DoubleSide })

// Centre east/south, cruising height, orbit radii, phase and signed number of
// birds. Gulls (+) soar along the cliffs, cormorants (−) also skim open water.
const routes = [
  [spawn.x + 8, spawn.z - 76, 86, 86, 70, -0.18, 6],
  [-359, -86, 29, 101, 68, 1.8, -5],
  [-910, -339, 18, 85, 73, 0.3, 7],
  [-530, 368, 35, 62, 46, -0.56, 7],
  [-335, 474, 11, 92, 70, 2.2, -4],
  [-733, 828, 21, 84, 62, 3.1, 4],
  [-1042, -893, 36, 100, 87, 4.9, 6],
  [-570, -790, 31, 85, 64, 5, 5],
  [166, -907, 38, 112, 84, -0.24, 8],
  [416, -862, 9, 73, 58, 2.1, -5],
  [742, -529, 19, 76, 60, 1.4, 6],
  [1111, -449, 21, 101, 83, -0.25, 4],
  [1622, -98, 24, 85, 66, 1.7, -4],
  [1708, 826, 17, 61, 94, 3.7, 9],
  [1533, 493, 17, 79, 77, 2.6, -4],
  [927, 463, 16, 95, 63, 4.9, 6],
  [196, 567, 16, 80, 71, 5.6, 4],
  [1119, 727, 6, 26, 42, -0.43, -4],
  ...fleet.map(([x, z], i) => [
    x - 5,
    z,
    i === 0 ? 41 : 28,
    68,
    91,
    0.48 + 2.39 * i,
    [7, 3, -5, 5, 6, -4, 3][i],
  ]),
]

// Measure the full loop once. Sweep in both directions to anticipate a climb
// before reaching a steep face. A moving ship can be anywhere in its patrol
// lane, even when frozen, so reserve the whole lane above its 22 m mast.
function altitudes(
  collision: Collision,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  base: number,
  offset: number,
) {
  const n = Math.ceil((tau * Math.max(rx, rz)) / 4)
  const h = new Float32Array(n)
  for (let j = 0; j < n; j++) {
    const a = (tau * j) / n
    const x = cx + Math.sin(a) * rx,
      z = cz + Math.cos(a) * rz
    const ground = collision.at(x, z)
    let safe = ground > 0 ? ground + 11 : 3.8
    // A wing can cross the narrow spur between consecutive centre samples.
    const [towerX, towerZ] = sites.maiden
    if (Math.abs(x - towerX) < 27 && Math.abs(z - towerZ) < 23) {
      safe = Math.max(safe, collision.at(towerX, towerZ) + 12)
    }
    for (const [u, v] of fleet) {
      if (Math.abs(x - u + 6.5) < 29 && Math.abs(z - v) < 151) safe = Math.max(safe, 29)
    }
    h[j] = Math.max(safe, base + 3.9 * Math.sin(a + offset) + 1.38 * Math.cos(3 * a + offset))
  }
  const slope = (0.31 * tau * Math.min(rx, rz)) / n
  for (const dir of [-1, 1]) {
    for (let i = 0; i < 2 * n; i++) {
      const j = (2 * n + dir * i) % n
      h[j] = Math.max(h[j], h[(j - dir + n) % n] - slope)
    }
  }
  return h.map((y, j) => (2 * y + h[(j + n - 1) % n] + h[(j + 1) % n]) * 0.25)
}

function routesFor(collision: Collision) {
  const rng = random(320573)
  return routes.flatMap(([x, z, y, w, d, start, count], group) => {
    const dark = count < 0
    const direction = group % 3 === 1 ? -1 : 1
    const rate = (direction * ((dark ? 14.5 : 11.8) + 2.3 * rng())) / Math.sqrt(w * d)
    let lag = 0
    return Array.from({ length: Math.abs(count) }, (_, i) => {
      const cx = x + (rng() - 0.5) * 3,
        cz = z + (rng() - 0.5) * 3
      const spread = (rng() - 0.5) * Math.min(19, w * 0.3)
      const rx = w + spread,
        rz = d + spread
      const seed = rng() * tau
      const phase = start - (direction * lag) / Math.min(w, d)
      lag += 6 + 7 * rng()
      const profile = altitudes(collision, cx, cz, rx, rz, y + (rng() - 0.5) * 8, seed)
      const size = (dark ? 1.04 : 0.97) + rng() * 0.19
      const beat = tau * ((dark ? 3.57 : 2.47) + 0.63 * rng())
      return { dark, cx, cz, rx, rz, phase, rate, profile, size, beat, seed, rank: i / Math.abs(count) }
    })
  })
}

const paths = new WeakMap<Heightfield, ReturnType<typeof routesFor>>()

export class Flock {
  readonly root = new T.Group()
  private readonly paths: ReturnType<typeof routesFor>
  private readonly batches: T.InstancedMesh[]
  private readonly pose = new T.Mesh(shapes[0], plumage)

  constructor(collision: Collision) {
    this.root.name = 'Xəzər quşları'
    this.paths = paths.get(collision.land) ?? routesFor(collision)
    paths.set(collision.land, this.paths)
    this.batches = shapes.map((shape, i) => {
      const n = this.paths.filter(b => Number(b.dark) === i).length
      const mesh = new T.InstancedMesh(shape, plumage, n)
      mesh.name = i ? 'Qarabatdaqlar' : 'Qağayılar'
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      // Allocate the entire morph texture before the first distance cull.
      mesh.setMorphAt(0, this.pose)
      mesh.visible = false
      this.root.add(mesh)
      return mesh
    })
  }

  update(time: number, eye: T.Vector3, quality: number) {
    const range = 191 + 115 * quality
    const pose = this.pose
    const amplitude = pose.morphTargetInfluences!
    for (const mesh of this.batches) {
      mesh.count = 0
      mesh.castShadow = false
    }
    for (const b of this.paths) {
      const { cx, cz, rx, rz, dark, seed, profile, rate } = b
      if (
        b.rank > 0.55 + quality * 0.23 ||
        Math.abs(cx - eye.x) > range + rx ||
        Math.abs(cz - eye.z) > range + rz
      )
        continue
      const a = time * rate + b.phase + 0.018 * Math.sin(time * 0.42 + seed)
      const sin = Math.sin(a),
        cos = Math.cos(a)
      const x = cx + rx * sin,
        z = cz + rz * cos
      const n = profile.length
      const u = ((((a / tau) % 1) + 1) % 1) * n
      const i = Math.floor(u)
      const h = profile[i],
        next = profile[(i + 1) % n]
      const blend = u - i
      const y = h + (next - h) * blend
      pose.position.set(x, y, z)
      const distance = pose.position.distanceToSquared(eye)
      if (distance > range * range) continue
      const arc = Math.hypot(rx * cos, rz * sin)
      const rise = (next - profile[(i + n - 1) % n]) * (1 - blend) + (profile[(i + 2) % n] - h) * blend
      const climb = (rise * Math.sign(rate) * n) / (2 * tau * arc)
      const bank = -Math.atan((rate * Math.abs(rate) * rx * rz) / (9.81 * arc))
      const phase = b.beat * time + seed
      const effort = smooth(
        dark ? -0.89 : -0.11,
        dark ? -0.29 : 0.63,
        Math.sin(time * 1.14 + seed) + 2.6 * climb,
      )
      const upper = (dark ? 0.07 : 0.19) + 0.65 * effort * Math.sin(phase) + 0.041 * Math.sin(2.7 * time + seed)
      // The hand trails the arm. It folds under the rising wing, then
      // straightens on the power stroke and rests in a shallow gull arch.
      const outer = -0.16 + effort * (0.87 * Math.sin(phase - 0.69) - 0.51 * Math.max(0, Math.cos(phase)) ** 2)
      amplitude[0] = Math.sin(upper)
      amplitude[1] = Math.cos(upper) - 1
      amplitude[2] = Math.sin(outer)
      amplitude[3] = Math.cos(outer) - 1
      pose.position.y -= 0.027 * effort * Math.sin(phase)
      pose.rotation.set(
        -Math.atan(climb),
        Math.atan2(rate * rx * cos, -rate * rz * sin),
        bank + 0.048 * Math.sin(time + seed),
        'YXZ',
      )
      pose.scale.setScalar(b.size * Math.max(0.001, smooth(range * range, 0.62 * range * range, distance)))
      pose.updateMatrix()
      const mesh = this.batches[Number(dark)]
      mesh.setMatrixAt(mesh.count, pose.matrix)
      mesh.setMorphAt(mesh.count++, pose)
      if (quality > 1 && distance < 190 ** 2) mesh.castShadow = true
    }
    for (const mesh of this.batches) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      mesh.instanceMatrix.needsUpdate = mesh.morphTexture!.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }
}
