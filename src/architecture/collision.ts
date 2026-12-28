import {
  bastions,
  gates,
  halls,
  homes,
  inside,
  minarets,
  roundCourt,
  run,
  spur,
  squareCourt,
  stalls,
  templeCourt,
  templeEdge,
  townEdge,
  walls,
  type PlanPoint,
} from './survey'

/**
 * Roof survey of the stronghold in local metres. An open throat is the sole
 * two-storey collision volume; the gatehouse roof is still solid above it.
 * Thin finials, flags, window ledges and individual blocks are decorative.
 */
export function palaceTop(x: number, z: number, y = Infinity, open = false): number {
  const a = Math.abs(x)
  const b = Math.abs(z)
  if (a > 95 || z < -73 || z > 78) return -Infinity

  // Bastions in the outer curtain, the twin gateposts and the inner keep.
  const inside = (cx: number, cz: number, radius: number) => (a - cx) ** 2 + (z - cz) ** 2 <= radius * radius
  if (inside(82, 60, 12)) return 46
  if (inside(82, -60, 12)) return 53
  if (inside(82, 0, 10.5)) return 41
  if (inside(20, 67, 9.8)) return 43
  if (inside(55, 29.2, 9.7)) return 58

  if (a < 20 && z >= 58 && z <= 78) {
    // Across the 15 m opening the ceiling follows the pointed arch profile.
    const s = a / 7.5
    const ceiling = 11.05 + 10.95 * Math.sqrt(Math.max(0, (1 - s) * (1 + 0.25 * s)))
    if (!open || s >= 1 || y + 1 >= ceiling) return 37
    return Math.max(0, ((62 - z) / 9) * 5.06)
  }
  if (a >= 78 && a <= 86 && b <= 60) return 35
  if ((z < -56 || (z > 56 && a >= 18)) && b <= 64 && a <= 82) return 35
  if (a < 7.5 && z > 53 && z < 58) return ((62 - z) / 9) * 5.06

  // Rear minaret and domes sit on the raised inner platform.
  const cupola = (cx: number, cz: number, r: number, floor: number) => {
    const d = Math.hypot(a - cx, z - cz) / r
    if (d > 1) return floor
    if (d < 0.095) return floor + r * 1.6 + 3.58
    return floor + r * (0.79 + 0.81 * Math.sqrt(1 - d * d) - 0.09 * d)
  }
  if (x < 0 && inside(49, -44, 6.5)) return cupola(49, -44, 5.6, 99.7)
  if (a <= 23 && z >= -43 && z <= -3) return cupola(0, -23, 18.5, 76)
  if (a >= 25 && a <= 52 && z >= -25 && z <= 5) return cupola(38.5, -10, 11, 64)
  if (a >= 24.8 && a <= 51.6 && z >= 13.8 && z <= 24.9) return 48.3
  if (a <= 55.42 && z >= -60.8 && z <= 31.1) return 37
  if (a >= 57.2 && a <= 70.3 && b <= 27.5) return 15
  if (a < 11.65 && z > 31.1 && z <= 49.4) return 5 + ((49.4 - z) / 18.95) * 5.03
  if (a <= 83 && z >= -58.5 && z <= 53.5) return 5
  return -Infinity
}

function footprint(plan: PlanPoint[], margin: number) {
  const edges = plan.map((p, i) => run(p, plan[(i + 1) % plan.length]))
  return (x: number, z: number) => {
    for (const { x: cx, z: cz, s, c } of edges) if ((x - cx) * s + (z - cz) * c > margin) return false
    return true
  }
}

const beak = footprint(spur, 0.12)
const outerTemple = footprint(templeEdge, 0.23)
const innerTemple = footprint(templeCourt, -0.17)

export function maidenTop(x: number, z: number) {
  if (x < -23 || x > 23 || Math.abs(z) > 19) return -Infinity
  const d = x * x + z * z
  if (d <= 8.05 ** 2 || beak(x, z)) return 28
  if (d <= 8.25 ** 2) return 11.9
  if (x >= -10.5 && x < -7.9 && Math.abs(z) <= 1.5) return 2
  if (x >= -13.35 && x < -10.5 && Math.abs(z) <= 1.04) return 1.79 - 0.22 * Math.floor((-x - 10.5) / 0.35)
  if (d <= 10.1 ** 2) return 0.32
  return -Infinity
}

function pointed(offset: number, span: number, apex: number, rise: number) {
  const t = (2 * Math.abs(offset)) / span
  return apex - rise + rise * Math.sqrt(Math.max(0, (1 - t) * (1 + 0.25 * t)))
}

/** Height of the actual stone soffit, without the player's head clearance. */
export function templeCeiling(x: number, z: number) {
  const a = Math.abs(x),
    b = Math.abs(z)
  if (a < 3.5 && z >= 19.31 && z <= 28.69) return pointed(a, 7, 6.3, 3.75)
  if (a > 5.31 || b > 5.31) return Infinity
  // The inner stone moulding projects forward from the nominal 3 m opening.
  if (a < 2.8 && b < 2.8) return 7.36
  if (Math.min(a, b) < 2.8) return pointed(Math.min(a, b), 6, 6.54, 3.44)
  return Infinity
}

export function templeTop(x: number, z: number, y = Infinity) {
  if (Math.abs(x) > 36 || Math.abs(z) > 36) return -Infinity
  const a = Math.abs(x),
    b = Math.abs(z)
  if (a <= 6.18 && z >= 19.31 && z <= 28.69) {
    if (a < 3.5 && y + 1 < templeCeiling(x, z)) return 0.18
    return 11.5
  }
  if (!outerTemple(x, z)) return -Infinity
  if (!innerTemple(x, z)) return 5.2
  if (Math.abs(x - 4.84) <= 1.07 && z >= 8.5 && z < 19.5)
    return 0.18 + (7.22 * Math.ceil((31 * (z - 8.5)) / 11)) / 31
  const d = Math.max(a, b)
  if (d <= 5.31) {
    if (y + 1 < templeCeiling(x, z) && (a < 2.8 || b < 2.8)) return d <= 1.3 ? 2.12 : 1.12
    if (Math.max(Math.abs(a - 4.05), Math.abs(b - 4.05)) <= 0.83) return 10.95
    const radial = (x * x + z * z) / 3.16 ** 2
    if (radial < 1) return 8.67 + 2.13 * Math.sqrt(1 - radial)
    return 8.43
  }
  if (d <= 6.5) return 0.18 + 0.235 * Math.ceil((6.5 - d) / 0.35)
  const px = Math.abs(x + 11.61),
    pz = Math.abs(z - 10.41)
  if (px <= 3.15 && pz <= 2.93) return px >= 2.39 || pz >= 2.21 ? 1 : 0.31
  return 0.18
}

// Small, static bins keep a camera or flame ray sampling the winding lanes
// from walking every house in the quarter. Even a corner plot fits in 13 m.
const districts = Array.from({ length: 12 * 10 }, () => [] as typeof homes)
for (const plot of homes) {
  for (let i = Math.floor((plot.x + 96 - 13) / 16); i <= Math.floor((plot.x + 96 + 13) / 16); i++) {
    for (let j = Math.floor((plot.z + 80 - 13) / 16); j <= Math.floor((plot.z + 80 + 13) / 16); j++) {
      districts[i + j * 12].push(plot)
    }
  }
}

export function cityTop(x: number, z: number, y = Infinity, open = false) {
  if (Math.abs(x) > 96 || z < -76 || z > 78) return -Infinity
  if (z >= 58 && x >= -13 && x <= 34) {
    for (const cx of gates) {
      if (Math.abs(x - cx) >= 7.5) continue
      return open && y + 1 < pointed(x - cx, 15, 22, 10.95) ? 0.14 : 28
    }
  }
  for (const [cx, cz, r, h] of bastions) {
    if ((x - cx) ** 2 + (z - cz) ** 2 <= r * r) return h
  }
  if (z >= 58 && x >= -13 && x <= 34) return 28
  for (const w of walls) {
    const dx = x - w.x,
      dz = z - w.z
    if (Math.abs(dx * w.s + dz * w.c) <= 2.94 && Math.abs(dx * w.c - dz * w.s) <= w.length / 2) return w.height
  }
  if (!inside(townEdge, x, z)) return -Infinity
  for (const [cx, cz, h] of minarets) {
    const d = (x - cx) ** 2 + (z - cz) ** 2
    if (d < 2.1 ** 2) return h - Math.sqrt(d) * 1.83
    if (d <= 3.5 ** 2) return h - 10
  }
  for (const [cx, cz, h, w, d, r] of halls) {
    const dx = x - cx,
      dz = z - cz
    if (Math.abs(dx) > w / 2 + 0.29 || Math.abs(dz) > d / 2 + 0.29) continue
    const d2 = dx * dx + dz * dz
    if (r === 5) {
      const satellite = (Math.abs(dx) - 7.41) ** 2 + (Math.abs(dz) - 5) ** 2
      if (satellite < 2.71 ** 2) return h + 2.71 * (0.3 + 0.86 * Math.sqrt(1 - satellite / 2.71 ** 2))
    }
    return d2 <= r * r ? h + r * (0.3 + 0.86 * Math.sqrt(1 - d2 / (r * r))) : h
  }
  for (const stall of stalls) {
    const v = (x - stall.x) * stall.s
    if (v < -4.81 || v > 4.81 || Math.abs(z - stall.z) > 8.96) continue
    if (v < -4.3 || v > 2.31) return 0.31
    const sag = Math.sin(Math.PI * (((z - stall.z + 9) / 6) % 1)) * 0.43
    return 3.96 - sag + ((2.31 - v) * 1.18) / 6.61
  }
  const blocks = districts[Math.floor((x + 96) / 16) + 12 * Math.floor((z + 80) / 16)]
  for (const p of blocks) {
    const dx = x - p.x,
      dz = z - p.z
    const u = dx * p.c - dz * p.s,
      v = dx * p.s + dz * p.c
    if (Math.abs(u) > p.width / 2 + 0.17 || Math.abs(v) > p.depth / 2 + 0.17) {
      if (p.balcony && Math.abs(u) < 2.86 && v >= p.depth / 2 && v <= p.depth / 2 + 1.76) return p.roof - 0.91
      continue
    }
    if (p.upper && Math.abs(u + p.width * 0.19) < 3.05 && Math.abs(v + p.depth * 0.19) < 2.4)
      return p.roof + 3.4
    return p.roof
  }
  return 0.14
}

/** The small keeps use their established roof sockets within nine metres. */
export function towerCourtTop(x: number, z: number, round: boolean, roof = 25) {
  if (Math.abs(x) > 19 || Math.abs(z) > 19) return -Infinity
  if (round && x * x + z * z <= 9.21 ** 2) return roof
  if (!round && (Math.abs(x) - 7.52) ** 2 + (Math.abs(z) - 7.52) ** 2 <= 1.86 ** 2) return 22
  if (Math.abs(z - 16) <= 1.5 && Math.abs(x) <= 3.72) return 6.3
  if (Math.abs(x - 12) <= 2.14 && Math.abs(z - 7) <= 0.21) return 4.17
  if ((x - 12) ** 2 + (z - 7) ** 2 <= 1.96 ** 2) return 1.48
  for (const w of round ? roundCourt : squareCourt) {
    const dx = x - w.x,
      dz = z - w.z
    if (Math.abs(dx * w.s + dz * w.c) <= 0.98 && Math.abs(dx * w.c - dz * w.s) <= w.length / 2 + 0.5) return 4.6
  }
  return -Infinity
}
