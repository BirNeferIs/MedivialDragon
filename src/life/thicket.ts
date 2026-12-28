import * as T from 'three/webgpu'
import { positionGeometry, positionLocal, uniform, vec3 } from 'three/tsl'
import { windAt } from '../flight'
import { onStreet } from '../geography/streets'
import {
  barchan,
  coastline,
  fields,
  hilltop,
  noise,
  random,
  roads,
  saltDistance,
  sites,
  smooth,
  spawn,
  villages,
  volcanoes,
  type Heightfield,
} from '../land'
import { bunchgrass, foliage, tamarisk } from './steppe'
import { RootShade, shadeTiles, type Plant } from './root-shade'

const forms = [tamarisk(true), tamarisk(false), bunchgrass(true), bunchgrass(false)]
const excluded = [
  [...sites.balaxani, 85, 68],
  [...sites.suraxani, 85, 70],
  [...sites.baki, 110, 96],
  [...sites.palace, 113, 114],
  [...sites.maiden, 32, 28],
  [...sites.ateshgah, 47, 47],
  [...sites.silk, 48, 39],
  [...sites.yanardag, 62, 46],
  [...sites.shah, 23, 23],
  [...sites.bridge, 208, 134],
  [spawn.x, spawn.z - 57, 0, 23, 94],
  ...hilltop.map(([x, z, y, r]) => [x, z, y, r + 10, r + 10]),
  ...fields.map(p => [...p, 82, 63]),
  ...villages.map(p => [...p, 85, 76]),
  ...roads.map(p => [...p, 0, 305, 16]),
]

function openGround(x: number, z: number) {
  if (onStreet(x, z, 1.38)) return false
  if (saltDistance(x, z) < 23 || (x < -1110 && z > 605)) return false
  if (x > -495 && z > -530 && coastline(x, z) > 123) {
    const n = noise(x * 0.003, z * 0.003),
      f = noise(x * 0.008, z * 0.008)
    if (barchan(x + 15 * n + 8 * f, z + 17 * f + 14 * n) > 5.2) return false
  }
  if (Math.abs(x - sites.palace[0]) < 44 && z > sites.palace[1] && z < sites.palace[1] + 257) return false
  for (const [u, v, , r] of volcanoes) if ((x - u) ** 2 + (z - v) ** 2 < (r * 1.51) ** 2) return false
  for (const [u, v, , w, d] of excluded) if (Math.abs(x - u) < w && Math.abs(z - v) < d) return false
  return true
}

type Patch = { centre: T.Vector3; plants: Plant[] }
const cache = new WeakMap<Heightfield, ReturnType<typeof scatter>>()

function scatter(land: Heightfield) {
  const seeds = random(98737),
    plots: Patch[] = []
  const silver = new T.Color(0xe7f9ee)
  const { ground } = land
  const o = new T.Object3D()
  // Establish a few clumps on the banks overlooking the first oil field.
  const banks = [
    [-252, -215],
    [-58, -156],
    [-88, -74],
    [-27, -73],
    [-114, -76],
    [-105, -272],
  ]
  for (let j = 0; j < 4950; j++) {
    // Independent streams keep a local terrain edit from resowing every hill.
    const rng = random(Math.floor(seeds() * 4294967296))
    const fringe = random(Math.floor(seeds() * 4294967296))
    const [x, z] = banks[j] ?? [rng() * 3600 - 1860, rng() * 2360 - 1220]
    const y = ground(x, z)
    if (y < 1.7 || y > 157 || !openGround(x, z)) continue
    const dx = (ground(x + 3, z) - ground(x - 3, z)) / 6
    const dz = (ground(x, z + 3) - ground(x, z - 3)) / 6
    const slope = Math.hypot(dx, dz)
    if (slope > 0.61 || slope < 0.018) continue
    const wet = smooth(141, 16, coastline(x, z))
    const cover = smooth(-0.08, 0.71, noise(x * 0.008, z * 0.008) + noise(x * 0.027, z * 0.027) * 0.27)
    if (j >= banks.length && rng() > 0.081 + 0.49 * wet + 0.47 * cover) continue
    // Long broken colonies follow the contour instead of covering dunes.
    const width = 2.7 + 9 * rng(),
      length = width + 7 + 18 * rng()
    const n = 2 + Math.floor((2 + wet * 3 + cover * 3) * rng())
    const size = 0.74 + 0.31 * wet + 0.39 * rng()
    const amount = 4 * n + Math.floor(11 * rng())
    const plants: Plant[] = []
    for (let i = 0; i < amount; i++) {
      const shrub = i < n
      const a = 2 * Math.PI * rng(),
        r = i === 0 ? 0 : Math.sqrt(rng())
      const u = Math.cos(a) * length * r,
        v = Math.sin(a) * width * r
      const px = x + (dz * u + dx * v) / slope,
        pz = z + (dz * v - dx * u) / slope
      const h = ground(px, pz)
      if (h < 1.28 || !openGround(px, pz)) continue
      const rise = Math.hypot(ground(px + 1, pz) - ground(px - 1, pz), ground(px, pz + 1) - ground(px, pz - 1))
      if (rise > 1.24) continue
      const s = shrub ? size * (i === 0 ? 1.34 : 0.56 + rng() * 0.69) : 0.57 + rng() * 0.82
      o.position.set(px, h, pz)
      o.rotation.y = (rng() - 0.5) * (shrub ? 1.78 : 2.88)
      o.scale.set(s * (0.81 + 0.45 * rng()), s * (0.76 + 0.39 * rng()), s * (0.84 + 0.36 * rng()))
      o.updateMatrix()
      const colour = new T.Color(0xffefd1)
        .lerp(silver, 0.42 * wet + 0.58 * rng())
        .multiplyScalar(0.71 + 0.48 * rng())
      plants.push({ shrub, matrix: o.matrix.clone(), colour, rank: i === 0 ? 0 : rng() })
      // Low offshoots and sheltered grasses cluster at the foot of a bush.
      if (shrub && fringe() < 0.73) {
        const count = 3 + Math.floor(fringe() * 6)
        for (let k = 0; k < count; k++) {
          const a = fringe() * 2 * Math.PI,
            d = (1.22 + fringe() * 2.56) * s
          const bx = px + d * Math.cos(a),
            bz = pz + d * Math.sin(a),
            by = ground(bx, bz)
          if (by < 1.28 || Math.abs(by - h) > d * 0.55 || !openGround(bx, bz)) continue
          const small = k === 0 && s > 0.81
          const scale = small ? 0.57 + fringe() * 0.41 : 0.51 + fringe() * 0.76
          o.position.set(bx, by, bz)
          o.rotation.y = (fringe() - 0.5) * 2.09
          o.scale.set(scale, scale * (small ? 0.64 : 0.86), scale)
          o.updateMatrix()
          plants.push({ shrub: small, matrix: o.matrix.clone(), colour, rank: fringe() })
        }
      }
    }
    if (plants.length) plots.push({ centre: new T.Vector3(x, y, z), plants })
  }
  return { plots, tiles: shadeTiles(land, plots) }
}

export class Thicket {
  readonly root = new T.Group()
  private readonly patches: Patch[]
  private readonly batches: T.InstancedMesh[]
  private readonly shade: RootShade
  private readonly clock = uniform(0)
  private readonly strength = uniform(0)
  private readonly previous = new T.Vector3()
  private quality = -1

  constructor(land: Heightfield) {
    this.root.name = 'Yulğun və çöl otları'
    const habitat = cache.get(land) ?? scatter(land)
    cache.set(land, habitat)
    this.patches = habitat.plots
    this.shade = new RootShade(habitat.tiles)
    this.root.add(this.shade.mesh)
    const m = new T.MeshStandardNodeMaterial({ roughness: 0.97, vertexColors: true, side: T.DoubleSide })
    // positionLocal already includes the instance matrix. Sample the gust in
    // metres but use original branch height to pin each root to the surface.
    const wave = positionLocal.x.mul(0.3).add(positionLocal.z.mul(0.71)).sub(this.clock.mul(3.9))
    const tip = positionGeometry.y.max(0).mul(0.81).min(1)
    const bend = wave.sin().mul(this.strength).mul(tip.mul(tip))
    m.positionNode = positionLocal.add(vec3(bend.mul(0.24), 0, bend))
    const sprays = m.clone()
    sprays.map = foliage
    sprays.alphaTest = 0.38
    this.batches = forms.map((g, i) => {
      const mesh = new T.InstancedMesh(g, i === 0 ? sprays : m, [448, 1536, 1024, 3072][i])
      mesh.name = ['Yulğun', 'Uzaq yulğun', 'Çöl otu', 'Uzaq çöl otu'][i]
      mesh.setColorAt(0, new T.Color())
      mesh.count = 0
      mesh.visible = false
      mesh.receiveShadow = i % 2 === 0
      this.root.add(mesh)
      return mesh
    })
  }

  update(time: number, eye: T.Vector3, quality: number) {
    this.strength.value = quality ? 0.063 + windAt(time) * 0.133 : 0
    this.clock.value = time
    if (this.quality === quality && eye.distanceToSquared(this.previous) < 6 ** 2) return
    this.quality = quality
    this.previous.copy(eye)
    const trees = 209 + 122 * quality,
      grass = quality ? 107 + 50 * quality : 0
    const treeDetail = quality ? 53 + 22 * quality : 0,
      grassDetail = quality ? 34 + 14 * quality : 0
    const density = 0.38 + 0.31 * quality
    this.shade.count = 0
    for (const mesh of this.batches) mesh.count = 0
    for (const patch of this.patches) {
      if (patch.centre.distanceToSquared(eye) > (trees + 55) ** 2) continue
      for (const { matrix, shrub, colour, rank, tiles } of patch.plants) {
        if (rank > density) continue
        const p = matrix.elements
        const d = (p[12] - eye.x) ** 2 + (p[13] - eye.y) ** 2 + (p[14] - eye.z) ** 2
        if (d > ((shrub ? trees : grass) * (1 - 0.24 * rank)) ** 2) continue
        const mesh = this.batches[shrub ? (d < treeDetail ** 2 ? 0 : 1) : d < grassDetail ** 2 ? 2 : 3]
        if (mesh.count === mesh.instanceMatrix.count) continue
        mesh.setMatrixAt(mesh.count, matrix)
        mesh.setColorAt(mesh.count++, colour)
        if (quality && tiles && d < (184 + quality * 57) ** 2) this.shade.add(tiles)
      }
    }
    this.batches[0].castShadow = quality > 0
    this.batches[2].castShadow = quality >= 3
    this.shade.upload()
    for (const mesh of this.batches) {
      mesh.visible = mesh.count > 0
      if (!mesh.visible) continue
      for (const a of [mesh.instanceMatrix, mesh.instanceColor!]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, mesh.count * a.itemSize)
        a.needsUpdate = true
      }
      mesh.computeBoundingSphere()
      mesh.boundingSphere!.radius += 0.22
    }
  }
}
