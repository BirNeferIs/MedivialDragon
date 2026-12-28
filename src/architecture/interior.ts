import type { Building } from '../flight'

/** Shared between masonry, the ground cut and the pedestrian collision surface.
 * The local +Z end is the top of the stair, with one flush landing tread. */
export const stair = {
  count: 22,
  entry: 6.98,
  tread: 0.425,
  rise: 0.158,
  stop: -4.12,
  pool: -4.66,
  exit: 8.25,
  approach: 12.25,
} as const
export const basin = -(stair.count - 1) * stair.rise
export const stairHeight = (z: number) =>
  -stair.rise * Math.max(0, Math.min(stair.count - 1, Math.floor((stair.entry - z) / stair.tread)))
/** The eye interpolates a continuous ramp, keeping the feet on actual treads. */
export const eyeHeight = (z: number) =>
  Math.min(0, Math.max(basin, ((z - stair.entry + stair.tread * 0.5) * stair.rise) / stair.tread)) + 1.64

export function stairFloor(b: Building, x: number, z: number, y: number) {
  if (b.kind !== 'ovdan' || b.broken) return
  const dz = z - b.z
  if (dz < stair.stop || dz > stair.exit || Math.abs(x - b.x) > 1.54) return
  const floor = b.y + stairHeight(dz)
  if (y >= floor - 0.62 && y <= floor + 2.24) return floor
}

export function nearStair(b: Building, x: number, z: number, y: number) {
  if (
    b.kind !== 'ovdan' ||
    b.broken ||
    Math.abs(x - b.x) > 1.54 ||
    z - b.z < stair.stop ||
    z - b.z > stair.approach
  )
    return false
  return Math.abs(y - (b.y + stairHeight(z - b.z))) < 0.52
}

/** Clearance for a person, including jambs, open timber leaves, roof posts,
 * the loft ladder, jars and the screen across the sleeping alcove. */
export function inHouse(x: number, z: number) {
  if (z > 7.36 || z < -5.37 || Math.abs(x) > 6.35) return false
  if (z >= 5) return Math.abs(x) < 0.69
  if (z > 1.83) return x > -1.55
  if (z > -0.32) return x > -0.84 && x < 0.035
  if (x < -3.21) return true
  if (x < -2.085) return Math.abs(z + 2.45) < 0.68
  return z > -2.52
}

export function roomFloor(b: Building, x: number, z: number, y: number) {
  if (b.broken || y < b.y - 0.6 || y > b.y + 2.39) return
  const u = x - b.x,
    v = z - b.z
  if (b.kind === 'house' && inHouse(u, v)) return b.y + (v > 6.49 ? 0 : 0.13)
  if (b.kind === 'caravanserai' && v >= 11.72 && v <= 24.33 && Math.abs(u) < 3.92)
    return b.y + (v > 23.7 ? 0 : 0.21)
}

export function interiorFloor(b: Building, x: number, z: number, y: number) {
  return b.kind === 'ovdan' ? stairFloor(b, x, z, y) : roomFloor(b, x, z, y)
}

export function approachRoom(b: Building, x: number, z: number, y: number) {
  if (b.broken || Math.abs(y - b.y) > 0.65) return false
  const u = x - b.x,
    v = z - b.z
  if (b.kind === 'house') return inHouse(u, v) || (v > 7 && v <= 11.65 && Math.abs(u) < 1.48)
  return b.kind === 'caravanserai' && Math.abs(u) < 3.92 && v > 10 && v <= 27.82
}

/** Before rising to the atlas, retrace the doorways. The camera stays upright
 * through the passage, traversing each segment at the same ground speed. */
export function backtrack(b: Building, x: number, z: number, progress: number) {
  const u = x - b.x,
    v = z - b.z
  const pts: [number, number][] = [[u, v]]
  if (b.kind === 'house') {
    if (v <= -0.32) {
      if (u < -2.085) pts.push([u, -2.32], [-0.4, -2.32])
      else pts.push([u, -1.24], [-0.4, -1.24])
    }
    if (v < 5) pts.push([v > 1.83 ? u : -0.4, 3.3], [0, 3.3])
    pts.push([0, 8.48])
  } else pts.push([u, 25.38])
  let length = 0
  const spans = pts.slice(1).map(([x1, z1], i) => {
    const d = Math.hypot(x1 - pts[i][0], z1 - pts[i][1])
    length += d
    return d
  })
  let left = progress * length
  for (const [i, span] of spans.entries()) {
    if (span > 0 && left <= span) {
      const f = left / span
      return [
        b.x + pts[i][0] + f * (pts[i + 1][0] - pts[i][0]),
        b.z + pts[i][1] + f * (pts[i + 1][1] - pts[i][1]),
      ]
    }
    left -= span
  }
  return [b.x + pts.at(-1)![0], b.z + pts.at(-1)![1]]
}
