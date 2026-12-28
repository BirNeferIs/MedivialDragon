import { limestone } from './stone'
import * as T from 'three/webgpu'
import { MeshStandardNodeMaterial } from 'three/webgpu'
import {
  texture,
  uv,
  mix,
  uniform,
  vec2,
  normalView,
  vec3,
  cameraPosition,
  smoothstep,
  positionWorld,
  sin,
} from 'three/tsl'
import { HALF, Heightfield, RES, STEP, clamp, noise, random, smooth, fields, roads, sites } from './land'

function grainMap() {
  const n = 512,
    grain = new Uint8Array(n * n * 4),
    rng = random(537)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x / n) * Math.PI * 2,
        v = (y / n) * Math.PI * 2
      const ripple = Math.sin(21 * v + Math.sin(u * 2 + Math.sin(v)) * 2.7 + Math.sin(5 * u + v) * 0.81)
      const g =
        195 +
        rng() * 33 +
        10 * ripple +
        7 * Math.sin(2 * v + u) +
        8 * Math.cos(5 * v - 3 * u) +
        6 * Math.sin(11 * v + 8 * u)
      grain.set([g, g, g, 255], 4 * (x + y * n))
    }
  const t = new T.DataTexture(grain, n, n)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.generateMipmaps = true
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

export class Terrain {
  root = new T.Group()
  waterTime = uniform(0)
  private water: T.Mesh
  private chunks: T.Mesh[] = []
  private detail = new T.Group()
  constructor(public land: Heightfield) {
    const grain = grainMap()
    const sand = limestone(grain)
    const dune = new T.Color(0xe7b873),
      ice = new T.Color(0xaab3b7),
      rock = new T.Color(0x775845)
    const beach = new T.Color(0xf5d698),
      field = new T.Color(0x90733e),
      dry = new T.Color(0xa69956)
    const shallows = new T.Color(0x60807d),
      dirt = new T.Color(0x94653d),
      c = new T.Color()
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
            const dx = (val(a - 1, b) - val(a + 1, b)) / (2 * STEP),
              dz = (val(a, b - 1) - val(a, b + 1)) / (2 * STEP)
            const slope = Math.hypot(dx, dz),
              len = Math.sqrt(1 + slope * slope)
            const n = noise(x * 0.008, z * 0.008),
              f = noise(x * 0.061, z * 0.061)
            c.copy(dune)
              .lerp(dry, smooth(0.22, 0.88, n) * 0.65)
              .lerp(rock, smooth(0.14, 0.78, slope + f * 0.19))
            c.lerp(rock, smooth(84, 260, y) * 0.64).lerp(ice, smooth(340, 450, y) * 0.58)
            c.lerp(beach, 1 - smooth(1, 11, y)).lerp(shallows, smooth(1, -6, y))
            for (const [px, pz] of fields) {
              const margin = Math.max(Math.abs(x - px) - 53, Math.abs(z - pz) - 43)
              if (margin < 16) c.lerp(field, 1 - smooth(0, 16, margin))
            }
            for (const [rx, rz] of roads)
              if (Math.abs(x - rx) < 306 && Math.abs(z - rz) < 15)
                c.lerp(dirt, (1 - smooth(230, 300, Math.abs(x - rx))) * (1 - smooth(1, 12, Math.abs(z - rz))))
            c.multiplyScalar(0.95 + 0.13 * f + 0.11 * n + 0.07 * noise(0.02 * x, z * 0.03))
            points.push(x, y, z)
            uvs.push(x / 24, z / 24)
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
    const water = new MeshStandardNodeMaterial({ roughness: 0.38, metalness: 0.11 })
    const h = texture(
      grain,
      uv()
        .mul(vec2(125, 316))
        .add(vec2(this.waterTime.mul(0.018), this.waterTime.mul(0.053))),
    ).r
    const h2 = texture(
      grain,
      uv()
        .mul(vec2(224, 121))
        .sub(vec2(this.waterTime.mul(0.06), this.waterTime.mul(0.014))),
    ).r
    const dist = smoothstep(100, 1750, cameraPosition.y)
    const large = texture(grain, uv().mul(vec2(5.8, 3.1))).r
    // Reuse the collision grid to follow the shoreline even inside small coves.
    // Store centimetre-scale depth changes close to shore in the red channel.
    const shelf = new Uint8Array(land.data.length * 4)
    for (let i = 0; i < land.data.length; i++) {
      const x = i % (RES + 1),
        z = Math.floor(i / (RES + 1))
      const edge = Math.min(x, z, RES - x, RES - z)
      const depth = -land.data[i] + 60 * (1 - smooth(0, 9, edge))
      shelf.set([255 * clamp((depth + 2) / 10), 255 * clamp(depth / 54), 255 * clamp(depth / 21), 255], i * 4)
    }
    const bathymetry = new T.DataTexture(shelf, RES + 1, RES + 1)
    bathymetry.magFilter = bathymetry.minFilter = T.LinearFilter
    bathymetry.needsUpdate = true
    const chart = texture(bathymetry, positionWorld.xz.add(HALF + STEP / 2).div(2 * HALF + STEP))
    const ripple = h.mul(0.42).add(h2.mul(0.58)).sub(0.825)
    const shore = chart.r.add(ripple.mul(0.97))
    const surf = sin(shore.mul(28).sub(this.waterTime.mul(2.2))).mul(0.065)
    const foam = smoothstep(0.27, 0.39, shore.add(surf)).oneMinus()
    const swell = sin(positionWorld.x.mul(0.081).add(positionWorld.z.mul(0.147)).sub(this.waterTime.mul(0.87)))
    const shallow = mix(new T.Color(0x76bbc1), new T.Color(0x036477), chart.b)
    const deep = mix(new T.Color(0x03243c), new T.Color(0x084358), smoothstep(0.62, 1.11, large))
    const sea = mix(shallow, deep, smoothstep(0.17, 0.81, chart.g))
    water.colorNode = mix(sea.mul(ripple.mul(dist.oneMinus()).mul(3.2).add(1)), new T.Color(0xe7fafe), foam)
    water.emissiveNode = sea.mul(dist.mul(0.3).add(0.035))
    water.normalNode = normalView
      .add(vec3(h.sub(0.83).add(swell.mul(0.044)), h2.sub(0.83), 0).mul(dist.oneMinus().mul(1.4)))
      .normalize()
    this.water = new T.Mesh(new T.PlaneGeometry(24500, 24500), water)
    this.water.rotation.x = -Math.PI / 2
    this.water.position.y = -0.05
    this.water.receiveShadow = true
    this.root.add(this.water, this.detail)
    this.dress()
  }
  private dress() {
    const rng = random(934)
    const { floor, ground } = this.land
    const rock = new T.DodecahedronGeometry(1, 1)
    const p = rock.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const n = noise(x * 5 + y, z * 5 - y) * 0.18
      p.setXYZ(i, x * (1 + n) + 0.14 * y, Math.min(0.67, y) * (1 + n), z * (1 - n))
    }
    rock.computeVertexNormals()
    const rocks = new T.InstancedMesh(rock, limestone(), 4700)
    const grass = new T.InstancedMesh(
      new T.ConeGeometry(0.12, 1, 4),
      new T.MeshStandardMaterial({ roughness: 0.95 }),
      17500,
    )
    const obj = new T.Object3D(),
      c = new T.Color()
    let nr = 0,
      ng = 0
    for (let i = 0; i < 19000; i++) {
      const x = rng() * 3370 - 1950,
        z = rng() * 3270 - 1720,
        y = ground(x, z)
      if (y < -4 || (Math.abs(z - sites.bridge[1]) < 103 && Math.abs(x - sites.bridge[0]) < 192)) continue
      const slope = Math.abs(floor(x + 4, z) - y) + Math.abs(floor(x, z - 4) - y)
      if (slope < 0.013) continue
      if (nr < 4700 && (slope > 2.5 || y < 5 || rng() < 0.04)) {
        const s = 0.35 + rng() ** 2 * (slope > 2.5 ? 9 : y < 5 ? 6 : 1.3)
        obj.position.set(x, y - 0.39 * s, z)
        obj.scale.set(s * (1 + rng()), s * (0.58 + rng()), s)
        obj.rotation.set(rng() * 0.42, 6.28 * rng(), 0.52 * rng())
        obj.updateMatrix()
        rocks.setMatrixAt(nr, obj.matrix)
        rocks.setColorAt(nr++, c.setHex(y < 5 ? 0x726255 : 0x997555).multiplyScalar(0.63 + rng() * 0.58))
      } else if (ng < 17480 && y > 6 && slope < 1.85 && rng() < 0.13) {
        const s = 0.5 + rng() * 0.94
        for (let j = 0; j < 11; j++) {
          obj.position.set(x + rng() * 1.6, y + 0.25 * s, z + rng() * 1.6)
          obj.rotation.set(rng() - 0.8, 0, rng() * 2 - 1)
          obj.scale.set(1.4, s * (0.6 + rng()), 1.2)
          obj.updateMatrix()
          grass.setMatrixAt(ng, obj.matrix)
          grass.setColorAt(ng++, c.setHex(rng() < 0.42 ? 0x82773c : 0xc9a658))
        }
      }
    }
    rocks.count = nr
    grass.count = ng
    rocks.receiveShadow = rocks.castShadow = true
    this.detail.add(rocks, grass)
  }
  update(time: number, quality: number, cam: T.Vector3) {
    this.waterTime.value = time
    this.detail.visible = quality > 0 && cam.y < 2000
    for (const mesh of this.chunks) {
      const sphere = mesh.geometry.boundingSphere
      mesh.visible =
        !sphere || cam.y > 520 || sphere.center.distanceTo(cam) < (quality === 0 ? 1550 : 2600) + sphere.radius
    }
  }
}
