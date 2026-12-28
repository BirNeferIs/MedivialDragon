import { random, type Heightfield } from '../land'

// Deliberately separate the planted trees from wild steppe vegetation. Their
// trunks block walkers, and the palace landing and gates need clear axes.
type Tree = { x: number; z: number; y: number; scale: number; angle: number }
type Grove = { x: number; z: number; r: number; trees: Tree[] }
const cache = new WeakMap<Heightfield, Grove[]>()
export function gardens(land: Heightfield) {
  const cached = cache.get(land)
  if (cached) return cached
  const groves: Grove[] = []
  const rng = random(780)
  const plant = (x: number, z: number, coordinates: number[][]) => {
    const trees: Tree[] = []
    let r = 0
    for (const [u, v, size = 1] of coordinates) {
      const a = x + u,
        b = z + v,
        h = land.ground(a, b)
      const slope = Math.max(
        Math.abs(land.ground(a + 1, b) - land.ground(a - 1, b)),
        Math.abs(land.ground(a, b + 1) - land.ground(a, b - 1)),
      )
      if (h < 3 || slope > 1.46) continue
      r = Math.max(r, Math.abs(u), Math.abs(v))
      trees.push({ x: a, z: b, y: h, scale: size * (0.83 + rng() * 0.38), angle: rng() * 6.28 })
    }
    groves.push({ x, z, r: r + 2, trees })
  }
  const avenue = (u: number, v: number, spacing: number, n: number, scale = 1) => {
    const row: number[][] = []
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) row.push([side * u, v + i * spacing, scale])
    return row
  }
  plant(-860, 146, [
    ...avenue(13.8, 85, 11.2, 4, 1.24),
    [-46, 85],
    [-51, 91],
    [-67, 84],
    [-63, 92],
    [-58, 97],
    [-73, 93],
    [47, 81],
    [44, 87],
    [54, 83],
    [60, 87],
    [73, 81],
    [72, 86],
    [69, 93],
    [51, 95],
    [87, 82],
    [89, 91],
    [95, 86],
    [-24, 125],
    [-18, 129],
    [-27, 137],
    [28, 125],
    [33, 130],
    [35, 137],
  ])
  plant(-624, 191, [
    ...avenue(10.5, 81, 8, 2),
    [32, 81],
    [34, 87],
    [39, 87],
    [42, 77],
    [55, 74],
    [53, 81],
    [-32, 76],
    [-36, 80],
    [-39, 73],
    [-46, 77],
    [-52, 71],
    [-58, 76],
    [-61, 67],
    [79, 58],
    [77, 69],
    [85, 54],
    [92, 39],
    [87, 45],
    [-90, 44],
    [-92, 33],
    [-86, 53],
    [-11, 106],
    [-15, 109],
    [32, 113],
    [38, 116],
    [47, 108],
    [43, 102],
  ])
  plant(-524, 312, [
    [-21, -15, 0.8],
    [-24, -10, 0.7],
    [-16, -12, 0.78],
    [7, 12, 0.75],
    [11, 16, 0.69],
  ])
  plant(420, -262, [
    [-31, 34],
    [-36, 32],
    [-24, 31],
    [-21, 36],
    [-11, 30],
    [11, 31],
    [34, 29],
    [39, 23],
    [35, 10],
    [36, -4],
    [-35, 6],
    [-38, -17],
    [-35, -23],
  ])
  plant(112, 50, [
    [-29, 28],
    [-24, 32],
    [-18, 30],
    [-11, 35],
    [13, 34],
    [19, 33],
    [26, 29],
    [34, 33],
  ])
  cache.set(land, groves)
  return groves
}
export function treeHeight(groves: Grove[], x: number, z: number) {
  for (const grove of groves) {
    if (Math.abs(x - grove.x) > grove.r || Math.abs(z - grove.z) > grove.r) continue
    for (const tree of grove.trees) {
      const d = ((x - tree.x) ** 2 + (z - tree.z) ** 2) / (tree.scale * tree.scale)
      if (d < 0.49) return tree.y + 9.5 * tree.scale
    }
  }
  return -Infinity
}
