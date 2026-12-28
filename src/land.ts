// Coordinates are metres. X is east, -Z is north, Y is altitude above the Caspian.
export const HALF = 2000,
  RES = 640,
  STEP = (2 * HALF) / RES
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export function smooth(a: number, b: number, v: number) {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function random(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
const rng = random(34769)
const noiseGrid = Float32Array.from({ length: 65536 }, () => rng() * 2 - 1)
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z)
  const u = smooth(0, 1, x - i),
    v = smooth(0, 1, z - j)
  const a = (j & 255) << 8,
    b = ((j + 1) & 255) << 8,
    c = i & 255,
    d = (i + 1) & 255
  return (
    (noiseGrid[a + c] * (1 - u) + noiseGrid[a + d] * u) * (1 - v) +
    (noiseGrid[b + c] * (1 - u) + noiseGrid[b + d] * u) * v
  )
}

export const sites = {
  balaxani: [70, 216, 23],
  ramana: [252, 36, 65],
  palace: [-230, -300, 176],
  baki: [-1120, 966, 90],
  mardakan: [867, -693, 80],
  nardaran: [411, -1470, 31],
  suraxani: [690, 666, 30],
  yanardag: [-863, -550, 88],
  sea: [1460, 15, 0],
  lair: [-955, -159, 145],
  bridge: [50, -36, 0],
  silk: [-530, 400, 34],
  saffron: [-185, 226, 24],
} as const
export type Site = keyof typeof sites
export const spawn = { x: 70, z: 403 }
export const arches = [-128, -64, 0, 64, 128].map(x => x + sites.bridge[0])
export const towers = ['ramana', 'mardakan', 'nardaran'] as const
export const castles = ['palace', 'baki'] as const
export const fields = [
  [-185, 226, 24],
  [565, 663, 30],
  [-663, 1002, 40],
  [-940, 710, 32],
] as const
export const villages = [
  [-387, 266, 29],
  [736, 490, 31],
  [-882, 982, 45],
  [613, -726, 55],
  [115, -908, 47],
  [-680, -790, 74],
] as const
export const roads = [
  [-409, 480],
  [494, 517],
  [-955, 810],
  [310, -816],
] as const
export const hilltop = [
  [-230, -300, 176, 133, 345],
  [-1120, 966, 90, 135, 319],
  [252, 36, 65, 25, 111],
  [867, -693, 80, 30, 156],
  [411, -1470, 31, 26, 106],
  [-863, -550, 88, 42, 200],
  [-955, -159, 145, 36, 178],
] as const
// Interior tablelands allow the stone foundations to sit flush with the same collision mesh.
const pads: number[][] = [
  [70, 216, 23, 69, 48],
  [690, 666, 30, 66, 50],
  [-530, 400, 34, 63, 51],
  [70, 403, 27, 30, 31],
  ...fields.map(([x, z, h]) => [x, z, h, 75, 57]),
  ...villages.map(([x, z, h]) => [x, z, h, 79, 69]),
]
// A shelf running out into the Caspian, with coves cut into either side of the
// eastern spur. Overlapping low-frequency curves keep the shore continuous.
function shore(x: number, z: number, n: number, f: number) {
  const cove = (cx: number, r: number) => Math.exp(-(((x - cx) / r) ** 2))
  const south = 1470 - 625 * cove(270, 438) - 270 * cove(-1315, 268) - 353 * cove(990, 237)
  const north = -1725 + 454 * cove(-772, 552) + 246 * cove(968, 204)
  const east = 1105 - 0.00015 * z * z + 113 * Math.sin(z * 0.006 + 0.28) + 45 * Math.sin(z * 0.018)
  const west = -1770 + 0.000086 * z * z - 88 * Math.sin(z * 0.0032) - 97 * Math.cos(z * 0.006)
  return (
    Math.min(x - west, east - x, south - z, z - north) + n * 140 + f * 73 + noise(0.025 * x, 0.025 * z) * 27
  )
}
export function landscape(x: number, z: number) {
  const n = noise(x * 0.003, z * 0.003),
    f = noise(x * 0.008, z * 0.008)
  const coast = shore(x, z, n, f)
  const west = smooth(-480, -1700, x + 155 * n)
  const ridge = 1 - Math.abs(noise(x * 0.0034, z * 0.0037) + 0.24 * f)
  const sand = Math.sin(z * 0.045 + x * 0.011 + 2.45 * f + 3.24 * n + 1.76 * Math.sin(x * 0.021))
  let y =
    35 +
    16 * n +
    9 * f +
    (7.2 - 3.1 * n) * sand +
    3 * Math.sin(x * 0.037 + z * 0.013 + f * 2) +
    2 * noise(x * 0.032, z * 0.026)
  y += west * (60 + 250 * ridge * ridge + 71 * f + 33 * noise(x * 0.018, z * 0.018))
  // Round the wind-carved western promontory back into the sea.
  y = y * smooth(-42, 170, coast) - (17 + 46 * smooth(-35, -340, coast)) * (1 - smooth(-50, 48, coast))
  // A shallow inland lake.
  const lake = Math.hypot(x - 93, (z + 1150) * 1.65)
  y = Math.min(y, -10 + smooth(93, 252, lake + n * 44) * 500)
  for (const [rx, rz] of roads) {
    const edge = Math.max(Math.abs(x - rx) - 197, Math.abs(z - rz) - 7)
    if (edge > 39) continue
    const k = smooth(0, 39, edge)
    const road = 34 + 7 * noise(x * 0.006, rz * 0.007) + 3 * noise(x * 0.018, rz * 0.006)
    y = road + (y - road) * k
  }
  for (const [px, pz, h, r, outer] of hilltop) {
    const d = Math.hypot(x - px, z - pz)
    if (d > outer + 80) continue
    const w = smooth(r, outer, d + (8 * f + 19 * n) * smooth(r, r + 45, d))
    y = h * (1 - w) + y * w + (1 - Math.abs(2 * w - 1)) * (f * 36 + noise(x * 0.05, z * 0.05) * 10)
  }
  for (const [px, pz, h, w, d] of pads) {
    const t = smooth(0, 55, Math.hypot(Math.max(0, Math.abs(x - px) - w), Math.max(0, Math.abs(z - pz) - d)))
    y = h + (y - h) * t
  }
  // A naturally eroded channel, with five unobstructed flight corridors.
  const dx = Math.abs(x - sites.bridge[0]),
    dz = Math.abs(z - sites.bridge[1])
  const flare = smooth(10, 96, dz)
  const bank = smooth(150 - flare * 27, 161 + flare * 18, dx + 22 * flare * f)
  const profile = -3 + bank * 53 + smooth(14, 105, dz) * bank * 6 * f
  const weight = smooth(94, 166, dz + smooth(18, 90, dz) * (17 * f + 12 * n + 0.00125 * dx * dx))
  const keep = smooth(21, 47, Math.hypot(x - sites.ramana[0], z - sites.ramana[1]))
  const mix = (1 - weight) * (1 - smooth(170, 225, dx)) * keep
  y += (profile - y) * mix
  return y
}

export class Heightfield {
  readonly data = new Float32Array((RES + 1) ** 2)
  constructor() {
    for (let j = 0; j <= RES; j++)
      for (let i = 0; i <= RES; i++) this.data[j * (RES + 1) + i] = landscape(i * STEP - HALF, j * STEP - HALF)
  }
  // Same diagonal as the two actual triangles per cell. No second height approximation.
  ground = (x: number, z: number) => {
    const gx = clamp((x + HALF) / STEP, 0, RES),
      gz = clamp((z + HALF) / STEP, 0, RES)
    const i = Math.min(RES - 1, Math.floor(gx)),
      j = Math.min(RES - 1, Math.floor(gz))
    const o = i + j * (RES + 1),
      u = gx - i,
      v = gz - j,
      a = this.data
    return u + v < 1
      ? a[o] * (1 - u - v) + a[o + 1] * u + a[o + RES + 1] * v
      : a[o + RES + 2] * (u + v - 1) + a[o + 1] * (1 - v) + a[o + RES + 1] * (1 - u)
  }
  floor = (x: number, z: number) => Math.max(this.ground(x, z), 0)
}
