import { ASH, DARK, PALE, WALNUT, type Mason, type Point, type Finish } from './geometry'

// Five households share the load-bearing walls and walking surface. The
// changing silhouettes and dyes live in the same shell as the masonry, so
// the frost and combustion materials always reach the fabric and joinery.
const dyes = [
  { cloth: 0xca5736, trim: 0xf2b75f, hearth: -4.98, cap: 1.72 },
  { cloth: 0x266477, trim: 0xbdd7cc, hearth: 4.28, cap: 1.04 },
  { cloth: 0xd89537, trim: 0x714235, hearth: -5.58, cap: 1.39 },
  { cloth: 0x933954, trim: 0xe4b983, hearth: 3.5, cap: 1.78 },
  { cloth: 0x328377, trim: 0xc8a056, hearth: -3.42, cap: 1.22 },
] as const
export const housePatterns = dyes.length

function canopy(m: Mason, style: number, cloth: number, trim: number) {
  // The ropes lift the corners. Between them the edge sags and the fabric
  // puckers along the warp. UVs stay continuous across the individual folds.
  const n = m.near ? 36 : m.far ? 4 : 12
  const rows = m.near ? 8 : m.far ? 1 : 3
  const panel: Finish = ['stripe', cloth]
  const fall = 0.25 + style * 0.059
  const warp = (u: number, v: number, drop = 0): Point => {
    const rim = Math.sin(Math.PI * u)
    const dip = (fall * (1 - v) + 0.085) * rim + 0.15 * Math.sin(v * Math.PI)
    const crease = Math.sin(12 * Math.PI * u) * (0.084 - 0.052 * v) * (1 - 0.26 * rim)
    return [1.47 + 5.02 * u, 3.12 + 1.46 * v - dip + crease - drop, 5.43 - 4.05 * v + drop * 0.24]
  }
  for (let i = 0; i < n; i++) {
    const a = i / n,
      b = (i + 1) / n
    for (let j = 0; j < rows; j++) {
      const l = j / rows,
        h = (j + 1) / rows
      m.face(warp(a, l), warp(b, l), warp(b, h), warp(a, h), panel, [a, l, b, h], 0.84, 0.98)
    }
    if (m.far) continue
    const edge = (u: number) => 0.27 + 0.084 * Math.sin(Math.PI * 6 * u) ** 2
    const offset = Math.floor(a * 2)
    m.face(
      warp(a, 0, edge(a)),
      warp(b, 0, edge(b)),
      warp(b, 0),
      warp(a, 0),
      style % 2 ? 'girih' : ['stripe', trim],
      [a * 2 - offset, 0, b * 2 - offset, 1],
    )
    if (m.near && i % 2 === 0) {
      const [x, y, z] = warp(a, 0, edge(a))
      m.drum(x, y - 0.135, z, 0.035, 0.145, trim, 5, 0.02)
    }
  }
  if (m.far) return
  for (const x of [1.55, 6.38]) {
    m.drum(x, 0.13, 5.34, 0.091, 3.09, WALNUT, 8)
    m.drum(x, 3.07, 5.34, 0.127, 0.2, trim, 8, 0.065)
  }
  m.block(3.97, 4.49, 1.396, 5.18, 0.16, 0.17, WALNUT)
}

export function household(m: Mason, style: number) {
  const { cloth, trim, hearth, cap } = dyes[style]
  canopy(m, style, cloth, trim)
  if (m.far) return
  // A raised rim on the flue catches a narrow band of sunlight.
  const stack = (x: number, h: number) => {
    m.block(x, 5.72, -4.4, 1.29, h + 0.28, 1.18)
    m.block(x, 6 + h, -4.4, 1.45, 0.17, 1.37, PALE)
    m.block(x, 6.17 + h, -4.4, 1.07, 0.045, 0.91, DARK)
    if (m.near)
      for (const s of [-1, 1]) {
        m.block(x + s * 0.558, 6.17 + h, -4.4, 0.127, 0.13, 1.11, ASH)
        m.block(x, 6.17 + h, -4.4 + s * 0.494, 1.04, 0.13, 0.122, ASH)
      }
  }
  stack(hearth, cap)
  if (style === 1) stack(hearth - 1.81, cap * 0.83)
  // Lintel, capstones and painted coping sit above the clear door arch.
  m.block(0, 3.8, 6.68, 3.14, 0.34, 0.096, style % 2 ? 'relief' : 'girih')
  m.block(0, 4.16, 6.21, 3.58, 0.17, 1.13, PALE)
  for (const s of [-1, 1]) {
    m.block(4.38 * s, 2.21, 6.22, 5.42, 0.13, 0.49, PALE)
    m.block(7.04 * s, 2.13, 6.22, 0.45, 0.49, 0.55, 'relief')
    if (style % 2 === 0) m.drum(s * 1.39, 4.33, 6.21, 0.198, 0.49, PALE, 8, 0.043)
    if (m.near) m.block(1.4 * s, 0.44, 6.66, 0.22, 3.32, 0.059, style % 2 ? 'girih' : 'relief')
  }
  if (style === 2 || style === 4) {
    // The narrow slats are over the service wing, clear of the roof landing.
    for (let i = 0; i < 8; i++) m.block(-7.04 + i * 0.44, 4.78, 5.17, 0.096, 0.78, 0.13, 'oak')
    for (const y of [4.92, 5.51]) m.block(-5.5, y, 5.17, 3.24, 0.095, 0.18, WALNUT)
    m.block(-5.06, 5.54, 5.36, 1.64, 0.055, 0.55, ['stripe', cloth])
    m.block(-5.06, 4.39, 5.61, 1.64, 1.2, 0.056, ['stripe', cloth])
    m.block(-5.06, 4.5, 5.65, 1.67, 0.19, 0.048, 'girih')
  } else if (style !== 0) {
    m.block(-5.41, 2.37, 5.39, 1.46, 1.86, 0.087, 'oak')
    for (const x of [-5.85, -5.41, -4.97]) m.block(x, 2.48, 5.46, 0.32, 1.61, 0.104, ['oak', cloth])
    m.block(-5.41, 2.23, 5.47, 1.85, 0.17, 0.49, PALE)
  }
}
