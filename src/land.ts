import { gridSize, relief, westColumns } from './geography/relief'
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
  balaxani: [-150, -194, 33],
  ramana: [86, -181, 68],
  palace: [-860, 146, 84],
  baki: [-624, 191, 32],
  mardakan: [784, -368, 48],
  nardaran: [156, -710, 40],
  suraxani: [227, 46, 30],
  yanardag: [-302, -429, 86],
  sea: [1070, 710, 0],
  lair: [-1420, 105, 195],
  bridge: [40, -498, 0],
  silk: [420, -262, 40],
  saffron: [654, -83, 28],
  maiden: [-524, 312, 8],
  ateshgah: [112, 50, 31],
  masazir: [-898, -340, 0],
  boyukshor: [-354, -87, 0],
  shah: [1710, 789, 3],
  mud: [-1440, 775, 197],
  mardakanRound: [644, -396, 39],
  village: [1016, -76, 25],
} as const
export type Site = keyof typeof sites
export const spawn = { x: sites.balaxani[0], z: sites.balaxani[1] + 187 }
export const arches = [-128, -64, 0, 64, 128].map(x => x + sites.bridge[0])
export const towers = ['ramana', 'mardakan', 'nardaran', 'mardakanRound'] as const
export const castles = ['palace', 'baki'] as const
export const fields = [sites.saffron, [-1200, 211, 78], [1285, 82, 21], [-816, -664, 42]] as const
export const villages = [
  [-1176, -231, 78],
  sites.village,
  [-541, -473, 52],
  [500, -573, 32],
  [381, 191, 19],
  [-1374, 546, 82],
] as const
export const roads = [
  [-1338, 353],
  [765, 100],
  [-1040, -535],
  [420, -410],
] as const
export const fleet = [
  [sites.sea[0], sites.sea[1]],
  [920, 780],
  [1230, 660],
  [700, 834],
  [-300, 620],
  [324, 660],
  [1490, 884],
] as const
export const hilltop = [
  [...sites.ramana, 25, 105],
  [...sites.mardakan, 26, 78],
  [...sites.mardakanRound, 24, 68],
  [...sites.nardaran, 26, 106],
  [...sites.yanardag, 32, 134],
  [...sites.lair, 38, 165],
] as const
// Flatten the footprint only. Rectangular terraces preserve the steep drop down to the bay.
const pads: number[][] = [
  [...sites.palace, 103, 110, 65],
  [...sites.baki, 101, 86, 34],
  [...sites.maiden, 25, 18, 17],
  [...sites.balaxani, 65, 42, 56],
  [...sites.suraxani, 64, 48, 30],
  [...sites.ateshgah, 38, 37, 26],
  [...sites.silk, 40, 32, 86],
  [spawn.x, spawn.z, 37, 9, 9, 59],
  [...sites.shah, 10, 10, 7],
  ...fields.map(([x, z, h]) => [x, z, h, 75, 57, 45]),
  ...villages.map(([x, z, h]) => [x, z, h, 79, 69, 44]),
]
export const volcanoes = [
  // summit x,z, height, radius, caldera radius
  [...sites.mud, 121, 14],
  [-1558, 827, 126, 62, 10],
  [-1386, 875, 104, 55, 9],
  [-1585, 709, 145, 61, 12],
] as const
export const saltLakes = [
  // centre, two semi-axes, rotation (clockwise from map east)
  [sites.masazir[0], sites.masazir[1], 116, 75, -0.73],
  [sites.boyukshor[0], sites.boyukshor[1], 142, 61, 0.41],
] as const
export function saltDistance(x: number, z: number) {
  let edge = 999
  for (const [px, pz, rx, rz, a] of saltLakes) {
    const dx = x - px,
      dz = z - pz
    if (Math.abs(dx) > 232 || Math.abs(dz) > 211) continue
    const c = Math.cos(a),
      s = Math.sin(a)
    const u = (dx * c + dz * s) / rx,
      v = (dz * c - dx * s) / rz
    edge = Math.min(
      edge,
      (Math.sqrt(u * u + v * v) - 1) * rz + 10 * noise(x * 0.015, z * 0.019) + 3 * noise(x * 0.05, z * 0.036),
    )
  }
  return edge
}
export function geographicPosition(lon: number, lat: number) {
  return { x: (lon - 49.962) * 4235, z: (40.424 - lat) * 5550 }
}
// Bilinear lookup of the signed distance to the Caspian and low-pass SRTM relief.
// Data is compiled into the game so the offline edition never fetches map tiles.
function sample(x: number, z: number, channel: number) {
  const width = gridSize + westColumns
  const a = clamp(((x + HALF) * (gridSize - 1)) / (2 * HALF) + westColumns, 0, width - 1)
  const b = clamp(((z + HALF) * (gridSize - 1)) / (2 * HALF), 0, gridSize - 1)
  const col = Math.min(width - 2, Math.floor(a)),
    row = Math.min(gridSize - 2, Math.floor(b))
  const offset = (row * width + col) * 2 + channel,
    lower = offset + width * 2,
    u = a - col,
    v = b - row
  return (
    (relief.charCodeAt(offset) * (1 - u) + relief.charCodeAt(offset + 2) * u) * (1 - v) +
    (relief.charCodeAt(lower) * (1 - u) + relief.charCodeAt(lower + 2) * u) * v
  )
}
export const coastline = (x: number, z: number) => 2 * (sample(x, z, 0) - 128)
export const reliefHeight = (x: number, z: number) => sample(x, z, 1) * 2
// Discrete crescent dunes. Wind travels along +Z, building a long ramp on
// the north face. Sand slips down the steep side between the two horns.
const dunes = (() => {
  const r = random(10581)
  const cells = []
  for (let j = -6; j <= 6; j++)
    for (let i = -6; i <= 12; i++) {
      const width = 74 + 69 * r(),
        angle = (r() - 0.5) * 0.63
      cells.push({
        x: (i + 0.5 + (r() - 0.5) * 0.56) * 187,
        z: (j + 0.5 + (r() - 0.5) * 0.6) * 142,
        width,
        length: width * (0.84 + 0.49 * r()),
        curl: width * (0.27 + 0.44 * r()),
        height: (0.11 + r() * 0.109) * width,
        c: Math.cos(angle),
        s: Math.sin(angle),
      })
    }
  return cells
})()

export function barchan(x: number, z: number) {
  const u = Math.floor(x / 187) + 6,
    v = Math.floor(z / 142) + 6
  let result = 0
  for (let j = Math.max(0, v - 1); j <= Math.min(12, v + 1); j++) {
    for (let i = Math.max(0, u - 1); i <= Math.min(18, u + 1); i++) {
      const d = dunes[i + 19 * j]
      const dx = x - d.x,
        dz = z - d.z
      const across = (d.c * dx + d.s * dz) / d.width
      const arc = 1 - across * across
      if (arc <= 0) continue
      const along = dz * d.c - dx * d.s - d.curl * (1 - arc)
      const t = along / (d.length * (along > 0 ? 0.32 : 1) * (0.45 + 0.55 * arc))
      if (t <= -1 || t >= 1) continue
      const envelope = arc * (1.55 - 0.55 * arc)
      const crest = (1 - Math.abs(t)) ** 1.45
      const shadow = along > 0 ? Math.sin(t * Math.PI) ** 2 * 0.135 : 0
      result += (crest - shadow) * d.height * envelope
    }
  }
  return result
}

export function landscape(x: number, z: number) {
  const n = noise(x * 0.003, z * 0.003),
    f = noise(x * 0.008, z * 0.008)
  const distance = coastline(x, z)
  const spit = smooth(1430, 1590, x) * smooth(332, 527, z) * smooth(-114, -32, distance)
  const north = smooth(-380, -726, z) * smooth(-1390, -1230, x)
  const cliff = north * smooth(-0.42, 0.45, noise(x * 0.006, 7.8) + n * 0.24)
  const coast = distance + (12 * f + 6 * noise(x * 0.034, z * 0.037)) * (1 - spit * 0.91)
  const duneZone = smooth(-915, 245, x) * smooth(-640, -385, z) * smooth(73, 154, coast)
  const ridges = duneZone > 0 ? barchan(x + 15 * n + 8 * f, z + 17 * f + n * 14) : 0
  const back = reliefHeight(x, z)
  const rock = smooth(-525, -1590, x)
  const contour = Math.abs(noise(x * 0.007, z * 0.012) + noise(x * 0.018, z * 0.016) * 0.33)
  const y0 =
    9 +
    back * (0.57 + rock * 0.12) +
    (13 + 18 * rock) * n +
    8 * f +
    Math.sin(x * 0.034 + z * 0.019 + f * 3) * 2.2 +
    duneZone * (ridges - 2.4) +
    3.6 * noise(x * 0.012 + f * 0.6, z * 0.018 + n) +
    rock * (16 - 27 * contour) +
    noise(x * 0.051, z * 0.053) * 1.5
  const seaBed = -(1.35 + smooth(0, -190, coast) * 45 + smooth(0, -55, coast) * 7) * (1 - 0.8 * spit)
  const beach = smooth(-22, 8, coast) * 2.5
  const outcrop = (1 - Math.abs(noise(x * 0.023, z * 0.018))) * 12 + 12
  const edgeHeight = cliff * outcrop * smooth(-3, 14, coast)
  let y =
    (coast < 0 ? seaBed * smooth(0, -8, coast) : 0) +
    beach * smooth(0, 5, coast) +
    edgeHeight +
    Math.max(2, y0 - 2.5 - edgeHeight) * smooth(2, 100 - 66 * cliff, coast) * (1 - spit * 0.95)
  if (spit > 0 && coast > 2) y += spit * (Math.sin(0.037 * z + 0.1 * x) * 0.52 + 0.55) * smooth(2, 9, coast)
  // Terrace the southern side of the walled town down to the seafront.
  // The coarse DEM includes a much higher ridge from the modern headland.
  if (x < -315 && x > -995 && z > 144 && z < 890 && coast > 0) {
    const bay = smooth(-995, -747, x) * smooth(-315, -461, x) * smooth(144, 280, z) * smooth(890, 509, z)
    const shelves =
      6 +
      smooth(0, 151, coast) * (6 + 3 * n + 2 * f) +
      14 * smooth(-575, -831, x) +
      47 * smooth(-660, -942, x) +
      15 * smooth(350, 255, z) +
      2.7 * noise(x * 0.019, z * 0.021)
    y += (Math.min(y, shelves) - y) * bay
  }
  const salt = saltDistance(x, z)
  if (salt < 86) {
    const level = 1.1 * smooth(0, 11, salt) - 5.4 * smooth(0, -34, salt) + 0.092 * salt
    y = level + smooth(7, 86, salt) * (y - level)
  }
  // Low rounded cones with a recessed, flat mud basin and eroded flanks.
  for (const [px, pz, h, r, basin] of volcanoes) {
    const dx = x - px,
      dz = z - pz,
      range = Math.hypot(dx, dz)
    if (range > r * 1.32) continue
    const a = Math.atan2(dz, dx)
    const d =
      range *
      (1 + (0.09 * Math.sin(7 * a) + 0.12 * Math.sin(3 * a + f) + f * 0.094) * smooth(basin, basin + 22, range))
    const rim = smooth(basin * 0.6, basin + 8, d)
    const erode = 3.8 * rim * (0.5 + 0.5 * Math.sin(15 * a + n * 5 + Math.sin(d * 0.057))) ** 3
    const clay = h + rim * 6.7 - erode - 14 * smooth(basin + 6, r, d)
    y = clay + smooth(basin + 4, r, d) * (y - clay)
  }
  for (const [rx, rz] of roads) {
    const edge = Math.max(Math.abs(x - rx) - 197, Math.abs(z - rz) - 7)
    if (edge > 39) continue
    const k = smooth(0, 39, edge)
    const road = 24 + 0.63 * reliefHeight(x, rz) + 4 * noise(x * 0.006, rz * 0.007)
    y = road + (y - road) * k
  }
  for (const [px, pz, h, r, outer] of hilltop) {
    const d = Math.hypot(x - px, z - pz)
    if (d > outer + 44) continue
    const w = smooth(r, outer, d + (7 * f + 12 * n) * smooth(r, r + 45, d))
    y = h * (1 - w) + y * w + (1 - Math.abs(2 * w - 1)) * (f * 16 + noise(x * 0.05, z * 0.05) * 8)
  }
  for (const [px, pz, h, w, d, blend] of pads) {
    const u = Math.abs(x - px) - w,
      v = Math.abs(z - pz) - d
    if (u > blend || v > blend) continue
    const outer = Math.hypot(Math.max(0, u), Math.max(0, v))
    const wiggle = smooth(0, 12, outer) * smooth(blend, blend * 0.52, outer) * (n * 7 + f * 5)
    const t = smooth(0, blend, outer + wiggle)
    y = h + (y - h) * t
  }
  const [px, pz, ph] = sites.palace
  const pRoad = Math.abs(x - px)
  if (pRoad < 68 && z > pz + 82 && z < pz + 260) {
    // Smooth carriage approach up the south side to the main portal.
    const path = smooth(68, 16, pRoad) * smooth(pz + 260, pz + 193, z)
    y += path * (Math.min(y, ph + Math.sin((z - pz) * 0.058) * smooth(110, 139, z - pz)) - y)
  }
  // A naturally eroded channel, with five unobstructed flight corridors.
  const dx = Math.abs(x - sites.bridge[0]),
    dz = Math.abs(z - sites.bridge[1])
  if (dx < 285 && dz < 200) {
    const shore = noise(x * 0.013, z * 0.025)
    const flare = smooth(7, 90, dz)
    // A rounded lake rather than a flat platform cut into the river valley.
    const radius = Math.hypot(dx / 175, dz / 133)
    const wave = (0.065 * shore + 0.048 * f + 0.039 * n) * smooth(0.42, 1.28, radius)
    const scatter = (1 - smooth(1.13, 1.52, radius)) * wave
    const bed = -4.7 + 7.6 * smooth(0.18, 1.06, radius + 1.5 * scatter) + 2.9 * shore + 2.5 * f + 2 * n
    const t = smooth(0.95, 1.48, radius + scatter)
    const valley = bed + (y - bed) * t
    // Only the cut-stone abutments need a level approach at deck height.
    const bank =
      smooth(150 - 10 * flare, 161 + 11 * flare, dx + 11 * shore * flare) *
      (1 - smooth(168, 226, dx)) *
      (1 - smooth(9, 84, dz + flare * (17 * f + 12 * shore)))
    y = valley + (50 - valley) * bank
  }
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
