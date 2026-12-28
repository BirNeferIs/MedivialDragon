import { Openings } from './geography/openings'
import { onStreet, streets } from './geography/streets'
import type { Building } from './flight'
import { limestone } from './stone'
import * as T from 'three/webgpu'
import { biome, duneCover, steppeCover, terrace } from './geography/biome'
import { grainMap, grainUV } from './geography/grain'
import { Caspian } from './geography/caspian'
import { Basins, mainland } from './geography/basins'
import { bunchgrass } from './life/steppe'
import {
  HALF,
  Heightfield,
  RES,
  STEP,
  clamp,
  fields,
  hilltop,
  noise,
  random,
  roads,
  sites,
  saltDistance,
  spawn,
  villages,
  volcanoes,
} from './land'

// Include clearance beyond each visual footprint for take-off, approaches,
// bridge crossings and the full travel of the caravans.
const clearings = [
  [...sites.bridge, 211, 146],
  [...sites.palace, 114, 118],
  [sites.palace[0], sites.palace[1] + 172, 0, 62, 102],
  [...sites.baki, 108, 98],
  [...sites.maiden, 36, 27],
  [...sites.balaxani, 87, 70],
  [...sites.suraxani, 86, 70],
  [...sites.silk, 49, 41],
  [...sites.ateshgah, 50, 49],
  [...sites.shah, 24, 24],
  [sites.lair[0], sites.lair[1] + 70, 0, 46, 82],
  [spawn.x, spawn.z - 60, 0, 32, 107],
  ...hilltop.map(([x, z, h, r]) => [x, z, h, r + 14, r + 14]),
  ...fields.map(p => [...p, 82, 63]),
  ...villages.map(p => [...p, 85, 76]),
  ...roads.map(p => [...p, 0, 306, 16]),
]

function clearForScenery(x: number, z: number, radius: number) {
  if (onStreet(x, z, radius)) return false
  if (saltDistance(x, z) <= 23 + radius) return false
  for (const [px, pz, , w, d] of clearings)
    if (Math.abs(x - px) < w + radius && Math.abs(z - pz) < d + radius) return false
  for (const [px, pz, , r] of volcanoes)
    if ((x - px) ** 2 + (z - pz) ** 2 < (r * 1.42 + radius) ** 2) return false
  return true
}

function boulder() {
  const rock = new T.IcosahedronGeometry(1, 1)
  const p = rock.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const n = noise(x * 5 + y, z * 5 - y) * 0.18
    p.setXYZ(i, x * (1 + n) + 0.14 * y, Math.min(0.67, y) * (1 + n), z * (1 - n))
  }
  rock.computeVertexNormals()
  return rock
}

export class Terrain {
  root = new T.Group()
  readonly sea: Caspian
  private basins: Basins
  private chunks: T.Mesh[] = []
  private openings = new Openings()
  bindOpenings(buildings: Building[]) {
    this.openings.bind(this.chunks, buildings)
  }
  private detail = new T.Group()
  // Collision reads the same triangles on every graphics profile.
  readonly rocks = new T.InstancedMesh(boulder(), limestone(), 4700)
  private readonly grass = new T.InstancedMesh(
    bunchgrass(false),
    new T.MeshStandardMaterial({ roughness: 0.97, side: T.DoubleSide, vertexColors: true }),
    7400,
  )
  private tufts = 0
  constructor(public land: Heightfield) {
    const grain = grainMap()
    const sand = limestone(grain)
    const c = new T.Color()
    const val = (i: number, j: number) => land.data[clamp(i, 0, RES) + clamp(j, 0, RES) * (RES + 1)]
    const num = 8,
      span = RES / num
    for (let cz = 0; cz < num; cz++)
      for (let cx = 0; cx < num; cx++) {
        const g = new T.BufferGeometry(),
          points: number[] = [],
          colors: number[] = [],
          normals: number[] = [],
          uvs: number[] = [],
          indices: number[] = []
        for (let j = 0; j <= span; j++)
          for (let i = 0; i <= span; i++) {
            const a = cx * span + i,
              b = cz * span + j,
              x = a * STEP - HALF,
              z = b * STEP - HALF,
              y = val(a, b)
            let dx = (val(a - 1, b) - val(a + 1, b)) / (2 * STEP),
              dz = (val(a, b - 1) - val(a, b + 1)) / (2 * STEP)
            // Blend gradients over the apron of a level settlement. Use
            // global grid indices so normals agree at every shared edge.
            const w = 0.71 * terrace(x, z)
            if (w > 0) {
              const nw = val(a - 5, b - 5),
                ne = val(a + 5, b - 5)
              const sw = val(a - 5, b + 5),
                se = val(a + 5, b + 5)
              dx += w * ((nw + sw - ne - se) / (20 * STEP) - dx)
              dz += w * ((nw + ne - sw - se) / (20 * STEP) - dz)
            }
            const slope = Math.hypot(dx, dz),
              len = Math.sqrt(1 + slope * slope)
            biome(x, z, y, slope, c, dz / len)
            points.push(x, y, z)
            grainUV(x, z, uvs)
            normals.push(dx / len, 1 / len, dz / len)
            colors.push(c.r, c.g, c.b)
            if (i < span && j < span) {
              const h = i + j * (span + 1)
              indices.push(h, h + span + 1, h + 1, h + 1, h + span + 1, h + span + 2)
            }
          }
        for (const [name, arr] of Object.entries({ position: points, normal: normals, uv: uvs, color: colors }))
          g.setAttribute(name, new T.Float32BufferAttribute(arr, name === 'uv' ? 2 : 3))
        g.setIndex(indices)
        const mesh = new T.Mesh(g, sand)
        mesh.receiveShadow = true
        mesh.name = 'Barxan ' + cx + ' ' + cz
        this.chunks.push(mesh)
        this.root.add(mesh)
      }
    this.sea = new Caspian(land, grain)
    this.basins = new Basins(land)
    this.root.add(this.sea.water, this.detail, this.basins.root, mainland(land, sand), streets(land))
    this.dress()
  }
  private dress() {
    const {
      grass,
      rocks,
      land: { ground },
    } = this
    const seeds = random(934),
      green = new T.Color(0xa6d369)
    const obj = new T.Object3D(),
      c = new T.Color()
    rocks.name = 'Əhəngdaşı və qırıntıları'
    grass.name = 'Çəmən topaları'
    rocks.count = grass.count = 0
    for (let i = 0; i < 21000; i++) {
      const x = seeds() * 3670 - 1940,
        z = seeds() * 2960 - 1540
      const y = ground(x, z)
      if (y < -2 || !clearForScenery(x, z, 1)) continue
      const dx = (ground(x + 3, z) - ground(x - 3, z)) / 6
      const dz = (ground(x, z + 3) - ground(x, z - 3)) / 6
      const slope = Math.hypot(dx, dz)
      const sand = duneCover(x, z, y)
      const rng = random(Math.imul(i + 1, 2654435761))
      const rockChance = slope > 0.52 ? 0.59 : y < 4 ? 0.38 : 0.032
      if (rng() < rockChance * (1 - 0.96 * sand)) {
        // Long outcrops run across the fall line. Small fragments break off
        // downhill. Sample a separate support point for every fragment.
        const size = 0.54 + rng() ** 2 * (slope > 0.52 ? 7.1 : y < 4 ? 4.2 : 1.65)
        const number = size < 1.25 ? 1 : 2 + Math.floor(3 * rng())
        const yaw = Math.atan2(dx, dz),
          u = Math.sin(yaw),
          v = Math.cos(yaw)
        for (let j = 0; j < number && rocks.count < rocks.instanceMatrix.count; j++) {
          const s = j === 0 ? size : size * (0.15 + 0.41 * rng())
          const drop = j === 0 ? 0 : size * (0.46 + rng())
          const side = j === 0 ? 0 : size * (rng() - 0.5) * 4
          const px = x + side * v - drop * u,
            pz = z - side * u - drop * v
          const py = ground(px, pz)
          if (py < -1.4 || !clearForScenery(px, pz, s * 2.4)) continue
          obj.scale.set(s * (1.18 + 0.59 * rng()), s * (0.81 + 0.42 * rng()), s)
          const tilt = Math.min(0.94, 0.84 * Math.atan(slope))
          const depth = (0.32 + tilt * 0.24) * obj.scale.y
          obj.position.set(px, py - depth, pz)
          obj.rotation.set(-tilt, yaw + (rng() - 0.5) * 0.59, (rng() - 0.5) * 0.31, 'YXZ')
          obj.updateMatrix()
          rocks.setMatrixAt(rocks.count, obj.matrix)
          rocks.setColorAt(
            rocks.count++,
            c.setHex(py < 3 ? 0x887664 : 0xac825f).multiplyScalar(0.73 + rng() * 0.53),
          )
        }
      } else if (y > 4 && slope < 0.53 && sand < 0.5) {
        const cover = steppeCover(x, z, y, slope, sand)
        if (rng() > 0.023 + cover * 0.46) continue
        const size = 0.58 + 0.73 * rng()
        const number = 3 + Math.floor((3 + 5 * cover) * rng())
        for (let j = 0; j < number && grass.count < grass.instanceMatrix.count; j++) {
          const px = x + (rng() - 0.5) * 7,
            pz = z + (rng() - 0.5) * 4
          const py = ground(px, pz)
          if (py < 3 || !clearForScenery(px, pz, 1)) continue
          const s = size * (0.6 + rng())
          obj.position.set(px, py, pz)
          obj.rotation.set(0, (rng() - 0.5) * 2.75, 0)
          obj.scale.set(s * 1.21, s, s * 1.1)
          obj.updateMatrix()
          grass.setMatrixAt(grass.count, obj.matrix)
          grass.setColorAt(
            grass.count++,
            c
              .setHex(0xffdb88)
              .lerp(green, cover * rng())
              .multiplyScalar(0.73 + 0.56 * rng()),
          )
        }
      }
    }
    this.tufts = grass.count
    grass.receiveShadow = true
    rocks.receiveShadow = rocks.castShadow = true
    this.detail.add(rocks, grass)
  }
  update(time: number, quality: number, cam: T.Vector3) {
    this.openings.update()
    this.sea.update(time, quality, cam)
    this.basins.update(time, quality, cam)
    this.detail.visible = cam.y < 2000
    this.rocks.castShadow = quality > 0
    this.grass.visible = quality > 0 && cam.y < 650
    this.grass.count = Math.floor(this.tufts * Math.min(1, 0.28 + 0.21 * quality))
    for (const mesh of this.chunks) {
      const sphere = mesh.geometry.boundingSphere
      mesh.visible =
        !sphere || cam.y > 520 || sphere.center.distanceTo(cam) < (quality === 0 ? 1550 : 2600) + sphere.radius
    }
  }
}
