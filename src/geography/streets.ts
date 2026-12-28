import * as T from 'three/webgpu'
import { STEP, clamp, noise, random, smooth, type Heightfield } from '../land'

/** Metres in the local game projection. The last value is a half-width.
 * Both Bakı portals join the palace road above the old Caspian shoreline.
 * Stop the paving at the threshold, leaving the inside of the gates alone. */
type Node = readonly [x: number, z: number, r: number]
export const promenades: readonly Node[][] = [
  [
    [-624, 265, 6.5],
    [-625, 278, 6],
    [-620, 291, 5.8],
    [-615, 308, 6.3],
    [-616, 325, 6.2],
    [-604, 336, 5],
    [-579, 337, 4.3],
    [-556, 331, 4.7],
    [-541, 319, 3.4],
    [-537, 312, 2.7],
  ],
  [
    [-603, 265, 6.4],
    [-603, 277, 5.4],
    [-608, 287, 4.8],
    [-615, 301, 5.2],
  ],
  [
    [-860, 224, 7.6],
    [-860, 258, 7.4],
    [-853, 288, 6.2],
    [-832, 312, 5.8],
    [-809, 333, 5.8],
    [-765, 347, 5.1],
    [-725, 339, 5.1],
    [-674, 314, 4.8],
    [-640, 314, 4.5],
    [-616, 325, 5.4],
  ],
  [
    [-583, 337, 3.9],
    [-568, 357, 3.5],
    [-536, 368, 3.2],
    [-513, 366, 2.8],
    [-500, 363, 1.2],
  ],
  [
    [-610, 335, 4.1],
    [-626, 368, 3.2],
    [-659, 400, 3],
    [-683, 440, 2.3],
    [-676, 479, 0.1],
  ],
  [
    [420, -239, 5.1],
    [420, -221, 5.7],
    [409, -206, 4.2],
    [396, -191, 3.6],
    [393, -168, 3.2],
    [407, -130, 2.7],
    [454, -107, 0.2],
  ],
  [
    [419, -223, 3.6],
    [441, -218, 3.1],
    [466, -238, 2.9],
    [467, -279, 3.4],
    [476, -312, 3],
    [521, -356, 2.7],
    [580, -406, 0.15],
  ],
  [
    [112, 79, 3.65],
    [112, 105, 4.4],
    [128, 134, 3],
    [183, 162, 2.7],
    [216, 155, 0.1],
  ],
]

function limestonePaving() {
  const n = 256,
    rng = random(69276),
    bytes = new Uint8Array(n * n * 4)
  const blocks = Array.from({ length: 16 * 8 }, () => 0.69 + 0.28 * rng())
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i + 0.58 * Math.sin(j * 0.33) + 0.61 * rng(),
        v = j + 0.9 * Math.sin(i * 0.17) + 0.62 * rng()
      const row = Math.floor((v + n) / 16) % 16,
        u = x + (row % 2) * 16 + row * 29
      const col = Math.floor(u / 32) % 8
      const a = u % 32,
        b = (v + n) % 16
      const edge = Math.min(a, 32 - a, b, 16 - b)
      const colour =
        blocks[row * 8 + col] *
        (0.84 + rng() * 0.27) *
        (0.48 + 0.52 * smooth(0.17, 1.56, edge)) *
        (1 + 0.16 * smooth(13.4, 14.65, b))
      const intensity = clamp(colour) * 255
      bytes.set([intensity, intensity * 0.961, intensity * 0.91, 255], (j * n + i) * 4)
    }
  const map = new T.DataTexture(bytes, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// A sparse mesh refines only the touched terrain triangles. Using the same
// grid origin, diagonal and an integral subdivision prevents an apron from
// cutting into steep hills or spanning a valley like a rigid plane.
const unit = STEP / 6
const stride = 8192
const material = new T.MeshStandardMaterial({
  map: limestonePaving(),
  roughness: 0.9,
  vertexColors: true,
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -2,
})

function survey() {
  const widths = new Map<number, number>()
  for (const path of promenades) {
    const guide = new T.CatmullRomCurve3(path.map(([x, z, r]) => new T.Vector3(x, r, z)))
    const line = guide.getPoints(Math.ceil(guide.getLength() / 5))
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i]
      const reach = Math.max(a.y, b.y) + 3.1
      const dx = b.x - a.x,
        dz = b.z - a.z
      const length2 = dx * dx + dz * dz
      for (
        let u = Math.floor((Math.min(a.x, b.x) - reach) / unit);
        u * unit <= Math.max(a.x, b.x) + reach;
        u++
      ) {
        for (
          let v = Math.floor((Math.min(a.z, b.z) - reach) / unit);
          v * unit <= Math.max(a.z, b.z) + reach;
          v++
        ) {
          const px = u * unit - a.x,
            pz = v * unit - a.z
          const t = clamp((px * dx + pz * dz) / length2)
          const margin = a.y + (b.y - a.y) * t - Math.hypot(px - dx * t, pz - dz * t)
          const key = u + v * stride
          if (margin > -2.7 && margin > (widths.get(key) ?? -3)) widths.set(key, margin)
        }
      }
    }
  }
  return widths
}

const paving = survey()
// The same half-widths also reserve a clear verge for the stone and brush
// scatter. Probe larger footprints on their outer rim as well as the centre.
export function onStreet(x: number, z: number, r: number) {
  if (z < -450 || z > 522 || x < -927 || x > 627 || (x > -450 && x < 65)) return false
  const margin = (u: number, v: number) =>
    paving.get(Math.round(u / unit) + stride * Math.round(v / unit)) ?? -Infinity
  if (margin(x, z) > -r - 0.67) return true
  for (let d = 2; d < r + 0.1; d += 3) {
    const steps = Math.ceil(d * 2.4)
    for (let i = 0; i < steps; i++) {
      const angle = (2 * Math.PI * i) / steps
      if (margin(x + Math.cos(angle) * d, z + Math.sin(angle) * d) > -2.28) return true
    }
  }
  return false
}

export function streets(land: Heightfield) {
  const points: number[] = [],
    indices: number[] = [],
    colors: number[] = [],
    uvs: number[] = []
  const index = new Map<number, number>()
  const stone = new T.Color(0xddb882),
    shoulder = new T.Color(0x977347),
    c = new T.Color()
  for (const [key, width] of paving) {
    // The signed grid is less than one half of stride in either direction.
    const v = Math.round(key / stride)
    const x = (key - v * stride) * unit,
      z = v * unit
    const h = land.ground(x, z)
    const variation = noise(x * 0.64, z * 0.59) + 0.68 * noise(x * 0.18, z * 0.21)
    const rim = width + variation * 0.83
    const tint = 0.96 + 0.13 * variation + 0.1 * noise(x * 0.093, z * 0.104)
    const coverage = smooth(-1.47, 1.3, rim) * smooth(0.8, 2.5, h)
    c.copy(shoulder)
      .lerp(stone, smooth(0.25, 2.31, rim))
      .multiplyScalar(tint)
    index.set(key, points.length / 3)
    points.push(x, h + 0.029, z)
    colors.push(c.r, c.g, c.b, coverage * clamp(0.84 + variation * 0.115))
    uvs.push((x * 0.983 + z * 0.183) / 7.4, (z * 0.983 - x * 0.183) / 7.4)
  }
  for (const [key, a] of index) {
    const b = index.get(key + 1),
      c = index.get(key + stride),
      d = index.get(key + stride + 1)
    if (b === undefined || c === undefined || d === undefined) continue
    if (!(colors[4 * a + 3] || colors[4 * b + 3] || colors[4 * c + 3] || colors[4 * d + 3])) continue
    indices.push(a, c, b, b, c, d)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  const road = new T.Mesh(g, material)
  road.name = 'Saraydan sahilə · daş yollar'
  road.receiveShadow = true
  road.renderOrder = -2
  return road
}
