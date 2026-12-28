import { random, villages } from '../land'

export type Lot = {
  x: number
  y: number
  z: number
  w: number
  d: number
  height: number
  scale: number
  angle: number
  type: 'tree' | 'textiles' | 'merchant' | 'trough' | 'pergola'
}

// Put the public fixtures between the houses. Their bases share the same
// reference height as the walk mesh, even when the houses are destroyed.
export const quarters = villages.map(([x, z, y], i) => {
  const rng = random(1933 + 127 * i)
  const lots: Lot[] = []
  const put = (
    type: Lot['type'],
    dx: number,
    dz: number,
    w: number,
    d: number,
    h: number,
    scale = 1,
    angle = 0,
  ) => {
    lots.push({ x: x + dx, y, z: z + dz, w, d, height: h, scale, type, angle })
  }
  const tree = (dx: number, dz: number, range = 3) => {
    const scale = 0.74 + 0.54 * rng()
    put(
      'tree',
      dx + (rng() - 0.5) * range,
      dz + (rng() - 0.5) * range,
      1.08 * scale,
      1.08 * scale,
      5.9 * scale,
      scale,
      rng() * 6.283,
    )
  }
  for (const [u, v] of [
    [-65, -40],
    [-64, 39],
    [-36, 46],
    [-9, 31],
    [28, 42],
    [33, 51],
    [61, 32],
    [28, -36],
    [-35, -25],
    [-9, -43],
    [-57, 4],
    [60, -27],
  ]) {
    if (rng() < 0.22 && Math.abs(u) > 43) continue
    tree(u, v, Math.abs(u) < 50 ? 3 : 7)
  }
  // Small groves, set back from the doors and from the two cart tracks.
  for (const [u, v] of [
    [-68, 51],
    [-63, 55],
    [-56, 60],
    [-67, 59],
    [-38, 57],
    [2, 56],
    [8, 59],
    [22, 55],
    [60, -43],
    [54, -53],
    [62, -54],
    [-17, -52],
    [1, -55],
    [-44, -51],
  ]) {
    if (rng() < 0.19) continue
    tree(u, v, 4)
  }
  put('trough', -39, -7, 3.25, 1.3, 1.1)
  put('pergola', 44, -9, 6.2, 3.8, 3.5)
  put('textiles', -8, -6, 4.5, 2.1, 2.9)
  put('merchant', 22, -7, 2.8, 1.95, 1.55)
  put('merchant', -57, 24, 2.8, 1.95, 1.55)
  put('textiles', 46, 23, 4.5, 2.1, 2.9)
  return { x, z, y, lots }
})

export function fixtureHeight(x: number, z: number) {
  for (const q of quarters) {
    if (Math.abs(q.x - x) > 77 || Math.abs(q.z - z) > 64) continue
    for (const p of q.lots) {
      const dx = Math.abs(x - p.x),
        dz = Math.abs(z - p.z)
      if (dx > p.w || dz > p.d) continue
      if (p.type === 'tree') {
        const r2 = (dx * dx + dz * dz) / (p.scale * p.scale)
        if (r2 > 0.98) continue
        const height = r2 < 0.34 ? p.height : 0.55 * p.scale
        return q.y + height
      }
      return q.y + p.height
    }
  }
  return -Infinity
}
