import { Color } from 'three/webgpu'
import {
  barchan,
  coastline,
  fields,
  noise,
  roads,
  saltDistance,
  sites,
  smooth,
  villages,
  volcanoes,
} from '../land'

// Both the high resolution play area and distant terrain share this palette.
const saltWhite = new Color(0xfff9ed),
  rose = new Color(0xe69999),
  clay = new Color(0x827269),
  bed = new Color(0x453d39)
const dune = new Color(0xe9ae5a),
  crest = new Color(0xffd482),
  ochre = new Color(0xd18439),
  limestone = new Color(0xc4a07d),
  rock = new Color(0x855642),
  summit = new Color(0xabb2b3)
const beach = new Color(0xffdfa2),
  wet = new Color(0xb07e50),
  shallows = new Color(0x53817b)
const straw = new Color(0xb3a349),
  sage = new Color(0x848646),
  field = new Color(0x987340),
  dirt = new Color(0xa76535)

// Soften the shading around inhabited terraces without moving their surface.
const terraces = [...fields, ...villages, sites.balaxani, sites.ateshgah, sites.suraxani, sites.silk]
export function terrace(x: number, z: number) {
  if (x < -1560 || x > 1465 || z < -848 || z > 730) return 0
  let d = Infinity
  for (const [px, pz] of terraces) {
    const dx = x - px,
      dz = z - pz
    d = Math.min(d, dx * dx + dz * dz)
  }
  if (d > 178 ** 2) return 0
  return smooth(158, 83, Math.sqrt(d) + 19 * noise(x * 0.014, z * 0.018))
}

// Follow the same displaced crests as the physical landscape. A steep
// slip face is still sand. Cool mineral bands are reserved for exposed rock.
export function duneCover(x: number, z: number, y: number) {
  if (x <= -915 || z <= -640 || y < 2) return 0
  const w = smooth(-915, 245, x) * smooth(-640, -385, z) * smooth(73, 154, coastline(x, z))
  if (w === 0) return 0
  const n = noise(x * 0.003, z * 0.003),
    f = noise(x * 0.008, z * 0.008)
  return smooth(0.1, 7.4, w * barchan(x + 15 * n + 8 * f, z + 17 * f + 14 * n))
}

// A shared mask makes the clumps grow out of the inter-dune grassland.
export function steppeCover(x: number, z: number, y: number, slope: number, sand: number) {
  const n = noise(x * 0.008, z * 0.008)
  const clumps = noise(x * 0.027, z * 0.027) + 0.29 * noise(x * 0.055, z * 0.071)
  const moisture = 0.18 * smooth(62, 11, y) + 0.1 * smooth(-350, -1370, x)
  return (
    smooth(-0.08, 0.76, n + 0.43 * clumps + moisture) *
    smooth(0.72, 0.19, slope) *
    smooth(185, 115, y) *
    smooth(2, 7, y) *
    (1 - sand)
  )
}

export function biome(x: number, z: number, y: number, slope: number, c: Color, normalZ = 0) {
  const brine = saltDistance(x, z)
  if (y <= -6 && brine > 35) return c.copy(shallows)
  const n = noise(x * 0.008, z * 0.008)
  const drift = noise(x * 0.023 + 0.8 * n, z * 0.032)
  const f = noise(x * 0.061 + 0.37 * drift, z * 0.061 - 0.36 * n)
  const sand = duneCover(x, z, y)
  const cover = steppeCover(x, z, y, slope, sand)
  const exposure = slope + 0.16 * f + 0.13 * drift - 0.55 * sand
  const high = smooth(65, 227, y)
  c.copy(dune)
    .lerp(crest, sand * 0.92)
    .lerp(ochre, sand * smooth(0.01, 0.63, normalZ) * 0.82)
    .lerp(straw, cover)
    .lerp(sage, cover * smooth(0.43, 0.88, cover))
    .lerp(limestone, smooth(0.16, 0.64, exposure) * 0.48 + 0.35 * high)
    .lerp(rock, 0.76 * smooth(0.32, 1.05, exposure) + 0.24 * high)
    .lerp(summit, smooth(305, 450, y) * 0.64)
  if (y < 12) {
    const tide = y + 0.54 * f + 0.45 * drift
    c.lerp(beach, smooth(10, 2.9, tide))
      .lerp(wet, smooth(3.4, 0.55, tide) * 0.93)
      .lerp(shallows, smooth(0, -5, y))
  }
  if (brine < 35) {
    const edge = brine + 5 * f + 3 * drift
    c.lerp(rose, smooth(33, 8, edge) * 0.54)
      .lerp(saltWhite, smooth(22, 5, edge))
      .lerp(rose, smooth(1, -8, brine) * 0.76)
  }
  if (x < -1150 && z > 530)
    for (const [px, pz, , radius, basin] of volcanoes) {
      const d = Math.hypot(x - px, z - pz)
      c.lerp(clay, smooth(radius, radius * 0.37, d + 6 * f)).lerp(bed, smooth(basin * 1.5, basin * 0.39, d))
    }
  for (const [px, pz] of fields) {
    if (Math.abs(x - px) > 114 || Math.abs(z - pz) > 104) continue
    const d = Math.hypot(x - px, 1.12 * (z - pz)) + 10 * drift + 5 * f
    c.lerp(sage, smooth(95, 51, d) * (0.53 + 0.24 * f)).lerp(field, smooth(63, 32, d) * 0.93)
  }
  for (const [px, pz] of villages) {
    if (Math.abs(x - px) > 153 || Math.abs(z - pz) > 153) continue
    const d = Math.hypot(x - px, (z - pz) * 1.14) + 17 * drift + 8 * f
    const verge = smooth(34, 74, d) * smooth(127, 71, d)
    c.lerp(straw, verge * 0.64)
      .lerp(sage, verge * smooth(-0.52, 0.68, f + 0.74 * n + drift) * 0.9)
      .lerp(dirt, smooth(66, 0, d) * 0.26)
  }
  for (const [rx, rz] of roads)
    if (Math.abs(x - rx) < 306 && Math.abs(z - rz) < 24) {
      const path = Math.abs(z - rz + 2 * drift + 3 * n)
      c.lerp(dirt, smooth(300, 168, Math.abs(x - rx)) * smooth(15, 1, path + 3 * f) * 0.85)
    }
  c.multiplyScalar(0.99 + 0.155 * f + 0.08 * n + 0.125 * drift)
  return c
}
