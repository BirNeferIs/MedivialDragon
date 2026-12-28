import type { SkinSurfaces } from './materials'
import { section, sides, vec, type Knot } from './sculpt'

// Sections follow the lip line. The last two values describe width and the
// distance from the lips to the top of the skull (or the bottom of the chin).
const skull: Knot[] = [
  [0, 0.851, -7.774, 0.002, 0.01],
  [0, 0.883, -7.705, 0.194, 0.174],
  [0, 0.904, -7.565, 0.339, 0.288],
  [0, 0.92, -7.386, 0.403, 0.349],
  [0, 0.934, -7.138, 0.389, 0.322],
  [0, 0.947, -6.879, 0.435, 0.378],
  [0, 0.95, -6.64, 0.532, 0.462],
  [0, 0.927, -6.36, 0.659, 0.639],
  [0, 0.804, -6.024, 0.721, 0.865],
  [0, 0.739, -5.681, 0.584, 0.819],
  [0, 0.875, -5.363, 0.254, 0.46],
  [0, 1, -5.287, 0.001, 0.01],
]
const mandible: Knot[] = [
  [0, 0.702, -7.633, 0.001, 0.01],
  [0, 0.72, -7.54, 0.185, 0.123],
  [0, 0.734, -7.38, 0.303, 0.194],
  [0, 0.73, -7.13, 0.322, 0.186],
  [0, 0.748, -6.862, 0.358, 0.197],
  [0, 0.778, -6.616, 0.406, 0.24],
  [0, 0.807, -6.38, 0.481, 0.289],
  [0, 0.862, -6.114, 0.545, 0.326],
  [0, 0.982, -5.936, 0.492, 0.317],
  [0, 0.978, -5.712, 0.001, 0.031],
]

// Flatten the inside of each jaw and form a rounded lip where it meets
// the scales. The gum, enamel roots and rim all sample this same curve.
function jawShell(b: SkinSurfaces, bone: number, path: Knot[], sign: number) {
  const rows = (path.length - 1) * 4
  for (let i = 0; i <= rows; i++) {
    const t = i / rows
    const [, y, z, w, height] = section(path, t)
    const thickness = Math.min(w * 0.24, sign > 0 ? 0.057 : 0.042)
    const gum = 1 + 0.013 * Math.sin(50 * z)
    for (let j = 0; j <= 24; j++) {
      const a = (Math.PI * j) / 24
      const arch = Math.sin(a)
      const x = w * Math.cos(a) * (1 + 0.124 * arch) * (gum + arch * (1 - gum))
      const lift = arch ** 0.88 * height
      const p = vec(x * sign, y + sign * lift, z)
      // Carve away the skin beneath the raised rim of each naris.
      if (sign > 0 && z < -7.3) {
        const d = Math.hypot((Math.abs(x) - 0.226) / 0.128, (p.y - 1.135) / 0.09, (z + 7.567) / 0.12)
        p.y -= 0.089 * Math.max(0, 1 - d * d)
      }
      const idx = b.skin.vertex(
        p,
        bone,
        0.68 + arch * 0.41,
        0.5 + (j / 24 - 0.5) * Math.min(1, w / 0.374),
        (z + 7.77) * 0.64 + lift * 0.32 * Math.max(0, 1 - t * 6),
      )
      if (i && j) b.skin.quad(idx - 26, idx - 25, idx, idx - 1)
    }
    for (let j = 0; j <= 10; j++) {
      const a = (Math.PI * j) / 10
      const x = -sign * Math.cos(a) * gum * w
      const inside = Math.sin(a)
      const depth = thickness * (inside ** 0.61 + 0.17 * Math.sin(39 * z) * inside)
      const idx = b.black.vertex(vec(x, y - sign * depth, z), bone, 1.67 - inside * 1.46, j / 10, t)
      if (i && j) b.black.quad(idx - 12, idx - 11, idx, idx - 1)
    }
  }
  for (const side of sides) {
    const lip: Knot[] = []
    for (let i = 0; i <= 24; i++) {
      const [, y, z, width] = section(path, (i / 24) * 0.78)
      const r = Math.min(0.033, width / 3)
      lip.push([side * width * 0.987, y + 0.012 * sign, z, r * 0.91, r])
    }
    b.plate.sweep(lip, bone, {
      steps: 1,
      sides: 7,
      shade: (f, a) => 0.32 + 0.17 * Math.sin(a) * sign + 0.071 * Math.cos(f * 69),
    })
  }
}

function dentition(b: SkinSurfaces, bone: number, upper: boolean) {
  const path = upper ? skull : mandible
  const sign = upper ? 1 : -1
  // Offset the arcades so the lower teeth close inside the upper fangs.
  const roots = upper
    ? [1.09, 1.35, 1.87, 2.55, 3.18, 3.73, 4.23, 4.7, 5.12, 5.6, 6.07, 6.51, 6.93]
    : [1.16, 1.53, 2, 2.57, 3.08, 3.58, 4.06, 4.51, 4.96, 5.43, 5.91, 6.33]
  for (const side of sides) {
    for (const [i, row] of roots.entries()) {
      const [, y, z, width] = section(path, row / (path.length - 1))
      const fang = i === (upper ? 3 : 4)
      const x = width * side * (i === 0 ? 0.336 : i === 1 ? 0.677 : upper ? 0.88 : 0.788)
      const length = fang
        ? upper
          ? 0.272
          : 0.191
        : (upper ? 0.149 : 0.121) + 0.018 * Math.cos(i * 1.68) - Math.max(0, i - 8) * 0.009
      const r = fang ? 0.061 : (upper ? 0.046 : 0.039) * (i < 2 ? 0.77 : 1)
      const flare = side * (upper ? 0.024 : 0.011)
      b.tooth.sweep(
        [
          [x, y + sign * 0.02, z, r * 0.77, r],
          [x + flare, y - sign * length * 0.48, z + length * 0.024, r * 0.66, r * 0.83],
          [x + 0.77 * flare, y - sign * length * 0.8, z + length * 0.18, r * 0.302, r * 0.331],
          [x - 0.11 * flare, y - sign * length, z + length * 0.388, 0.0002],
        ],
        bone,
        {
          up: vec(0, 0, 1),
          sides: 7,
          steps: 1,
          shade: (f, a) => 0.19 + 0.765 * Math.sqrt(f) + 0.045 * Math.cos(3 * a),
        },
      )
    }
  }
}

export function sculptJaws(b: SkinSurfaces, head: number, jaw: number, tongue: number) {
  jawShell(b, head, skull, 1)
  jawShell(b, jaw, mandible, -1)
  dentition(b, head, true)
  dentition(b, jaw, false)
  // Attach both edges of each flexible cheek fold inside the gums.
  for (const side of sides) {
    for (let row = 0; row <= 4; row++) {
      const f = row / 4
      const fold = Math.sin(Math.PI * f)
      for (let col = 0; col <= 5; col++) {
        const t = col / 5
        const p = vec(
          side * (0.486 + t * 0.057 - f * 0.093 - 0.061 * fold),
          1.031 - 0.338 * f,
          -6.56 + 0.566 * t + 0.104 * fold,
        )
        const k = b.skin.vertex(p, [head, jaw, f], 0.29, t * 0.28, f * 0.31)
        if (row && col) {
          if (side > 0) b.skin.quad(k - 7, k - 6, k, k - 1)
          else b.skin.quad(k - 7, k - 1, k, k - 6)
        }
      }
    }
  }
  b.light.oval([0, 0.793, -6.298], [0.26, 0.143, 0.168], [head, jaw, 0.53])
  b.plate.sweep(
    [
      [0, 0.797, -6.094, 0.25, 0.162],
      [0, 0.829, -6.454, 0.289, 0.108],
      [0, 0.816, -6.838, 0.196, 0.056],
      [0, 0.795, -7.115, 0.121, 0.037],
      [0, 0.797, -7.206, 0.002],
    ],
    tongue,
    { sides: 12, shade: () => 0.39 },
  )
  b.light.sweep(
    [
      [0, 0.911, -6.389, 0.051],
      [0, 0.891, -6.667, 0.029],
      [0, 0.851, -6.951, 0.015],
      [0, 0.81, -7.168, 0.001],
    ],
    tongue,
    { sides: 6 },
  )
  b.plate.sweep(
    [
      [0, 0.697, -7.515, 0.103],
      [0, 0.568, -7.473, 0.184, 0.123],
      [0, 0.515, -7.228, 0.102, 0.074],
      [0, 0.48, -6.981, 0.002],
    ],
    jaw,
    { sides: 8, shade: t => 0.48 + 0.45 * t },
  )
}
