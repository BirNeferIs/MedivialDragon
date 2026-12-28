import { chain, section, sides, vec, type Knot } from './sculpt'
import { Rig, type Joint, type Pose } from './rig'
import { sculptHead } from './head'
import type { SkinSurfaces } from './materials'

// Skull base, cervical arch, shoulders, ribs, haunch and the tapering tail.
// Each cross-section carries independent lateral and dorsoventral radii.
const spine: Knot[] = [
  [0, 1.04, -5.97, 0.39, 0.392],
  [0, 1.01, -5.47, 0.5, 0.519],
  [0, 1.08, -4.91, 0.48, 0.515],
  [0, 1.025, -4.29, 0.47, 0.515],
  [0, 0.85, -3.61, 0.525, 0.62],
  [0, 0.51, -2.85, 0.588, 0.704],
  [0, 0.16, -2.15, 0.761, 0.881],
  [0, 0.015, -1.35, 1.016, 1.064],
  [0, -0.071, -0.65, 1.12, 1.189],
  [0, -0.16, 0.04, 0.997, 1.079],
  [0, -0.125, 0.8, 0.817, 0.877],
  [0, -0.035, 1.51, 0.859, 0.813],
  [0, 0.035, 2.163, 0.723, 0.683],
  [0, 0.031, 2.87, 0.548, 0.52],
  [0, -0.017, 3.83, 0.429, 0.41],
  [0, -0.094, 4.93, 0.338, 0.325],
  [0, -0.17, 6.04, 0.267, 0.256],
  [0, -0.215, 7.206, 0.2, 0.2],
  [0, -0.197, 8.246, 0.15, 0.164],
  [0, -0.14, 9.34, 0.12, 0.129],
  [0, 0.02, 10.383, 0.088, 0.111],
  [0, 0.293, 11.323, 0.079, 0.085],
  [0, 0.638, 12.124, 0.001, 0.001],
]

export function profile(z: number) {
  let i = 0
  while (i < spine.length - 2 && z > spine[i + 1][2]) i++
  const f = (z - spine[i][2]) / (spine[i + 1][2] - spine[i][2])
  return section(spine, (i + f) / (spine.length - 1))
}

function leg(s: number, fore: boolean, rig: Rig, b: SkinSurfaces) {
  const suffix = (fore ? 'fore ' : 'hind ') + (s > 0 ? 'R' : 'L')
  const z = fore ? -1.29 : 1.59
  const knee = z + (fore ? 0.41 : -0.494)
  const foot = z + (fore ? -0.296 : 0.213)
  const thigh = rig.bone('Shoulder ' + suffix, [0.781 * s, 0.027, z], rig.body)
  const shank = rig.bone('Elbow ' + suffix, [1.28 * s, -1.041, knee], thigh)
  const ankle = rig.bone('Ankle ' + suffix, [1.18 * s, -2.191, foot], shank)
  const thickness = fore ? 0.4 : 0.523
  b.skin.sweep(
    [
      [s * 0.712, 0.452, z, 0.216],
      [s * 0.924, 0.048, z, thickness * 0.926, thickness * 1.205],
      [s * 1.139, -0.503, z + (knee - z) * 0.408, thickness, thickness * 1.2],
      [s * 1.28, -0.978, knee, 0.263],
      [s * 1.222, -1.174, knee, 0.193],
    ],
    t => [rig.body.slot, thigh.slot, Math.min(1, t * 2.34)],
    { sides: 16, steps: 4, repeat: 1.6 },
  )
  b.skin.sweep(
    [
      [s * 1.286, -0.988, knee, 0.206],
      [s * 1.312, -1.239, knee + (foot - knee) * 0.116, 0.294],
      [s * 1.223, -1.629, knee + (foot - knee) * 0.677, 0.22],
      [s * 1.171, -2.108, foot, 0.156],
      [s * 1.18, -2.282, foot, 0.203],
    ],
    shank.slot,
    { sides: 13, steps: 3 },
  )
  b.skin.oval([s * 1.18, -2.271, foot - 0.092], [0.313, 0.198, 0.414], ankle.slot, 1.06)
  for (let i = 0; i < 4; i++) {
    const t = i / 3,
      x = s * (1.321 + 0.091 * t),
      y = 0.072 - 0.878 * t
    const zz = z + t * (knee - z)
    b.plate.sweep(
      [
        [x - s * 0.309, y, zz - 0.236, 0.178],
        [x, y, zz, 0.257, 0.193],
        [x + s * 0.197, y + 0.015, zz + 0.441, 0.001],
      ],
      thigh.slot,
      {
        sides: 7,
        shade: (v, a) => 0.48 + 0.664 * v + 0.123 * Math.cos(a * 2),
      },
    )
  }
  b.claw.sweep(
    [
      [s * 1.311, -1.008, knee, 0.147],
      [s * 1.424, -0.975, knee + 0.295, 0.098],
      [s * 1.521, -0.844, knee + 0.683, 0.001],
    ],
    shank.slot,
  )
  const digits: Joint[] = []
  for (let i = -1; i <= 1; i++) {
    const x = s * (1.18 + i * 0.171),
      end = foot - 0.672 + 0.097 * Math.abs(i)
    const toe = rig.bone('Toe ' + suffix + '.' + i, [x, -2.285, foot - 0.194], ankle)
    b.skin.sweep(
      [
        [x, -2.277, foot - 0.179, 0.136],
        [x + s * 0.046 * i, -2.268, foot - 0.382, 0.143],
        [x + s * 0.093 * i, -2.324, end, 0.089],
      ],
      toe.slot,
      { sides: 9 },
    )
    b.claw.sweep(
      [
        [x + s * 0.073 * i, -2.312, end + 0.137, 0.104],
        [x + s * 0.11 * i, -2.315, end - 0.037, 0.075],
        [x + s * 0.137 * i, -2.498, end - 0.181, 0.002],
      ],
      toe.slot,
      { sides: 8, shade: t => 0.6 + t * 0.92 },
    )
    digits.push(toe)
  }
  return { thigh, shank, ankle, digits, s, fore }
}

export class Body {
  readonly skull: ReturnType<typeof sculptHead>
  private readonly neck: Joint[] = []
  private readonly tail: Joint[] = []
  private readonly legs: ReturnType<typeof leg>[] = []

  constructor(rig: Rig, b: SkinSurfaces) {
    let parent = rig.body
    for (let i = 0; i < 8; i++) {
      const z = -1.97 - i * 0.462
      parent = rig.bone('Cervical ' + (i + 1), [0, profile(z)[1], z], parent)
      this.neck.push(parent)
    }
    this.skull = sculptHead(rig, parent, b)
    parent = rig.body
    for (let i = 0; i < 24; i++) {
      const z = 1.785 + i * 0.43
      parent = rig.bone('Caudal ' + (i + 1), [0, profile(z)[1], z], parent)
      this.tail.push(parent)
    }
    const neckSlots = [0, ...this.neck.map(n => n.slot), this.skull.head.slot]
    const tailSlots = [0, ...this.tail.map(n => n.slot)]
    const weight = (z: number) =>
      z < 0 ? chain(neckSlots, (-z - 1.74) / 0.462 + 0.5) : chain(tailSlots, (z - 1.57) / 0.43 + 0.5)
    b.skin.sweep(spine, (_, p) => weight(p.z), {
      sides: 32,
      repeat: 3,
      steps: 6,
      ridge: (t, a) => 1 + 0.014 * Math.cos(6 * a) + 0.021 * Math.sin(t * 177),
      shade: (_, a) => 0.861 + 0.236 * Math.sin(a) + 0.073 * Math.cos(6 * a),
    })
    // Raised scutes interrupt the smaller scale pattern along the neck and tail.
    for (let z = -5.52, row = 0; z < 11.66; row++) {
      const [, y, , rx, ry] = profile(z)
      const r = Math.min(0.83, 0.18 + ry * 0.84),
        root = weight(z)
      const saddle = z > -2.81 && z < -0.58
      const height = saddle ? 0.09 : r * (0.85 + 0.22 * Math.sin(row * 4.53))
      const base = y + ry * 0.95
      const sweep = r * (1.13 + 0.26 * Math.sin(row * 4.1))
      const scale = r * 0.23
      b.horn.sweep(
        [
          [0, base - scale, z - scale, scale],
          [0, base + height * 0.37, z + sweep * 0.22, scale * 0.77],
          [0, base + height * 0.67, z + sweep * 0.68, scale * 0.361],
          [0, base + height, z + sweep, 0.001],
        ],
        root,
        {
          sides: 8,
          steps: 3,
          shade: (t, a) => 0.196 + 1.01 * t + 0.09 * Math.cos(a * 4),
        },
      )
      b.crystal.sweep(
        [
          [0, base - scale, z - scale, scale],
          [0, base + height * 0.39, z + sweep * 0.32, scale * 0.814],
          [0, base + height * 1.32, z + sweep * 0.72, 0.001],
        ],
        root,
        {
          sides: 6,
          steps: 2,
          shade: (t, a) => 0.582 + 0.873 * t + 0.184 * Math.cos(a * 3),
        },
      )
      for (const s of sides) {
        const limit = z < 3 ? 3 : 1
        for (let line = 0; line < limit; line++) {
          const a = 0.51 + line * 0.622 + 0.09 * Math.cos(row * 2.42)
          const nx = s * Math.sin(a),
            ny = Math.cos(a)
          const x = nx * rx,
            py = y + ny * ry
          const lift = (saddle ? 0.088 : 0.39 - line * 0.085 + 0.095 * Math.cos(row * 3.5)) * r
          const width = (0.341 - line * 0.039) * r
          b.plate.sweep(
            [
              [x * 0.833, py - ny * ry * 0.189, z - 0.24 * r, width * 0.712, width * 0.51],
              [x, py, z + 0.11 * r, width, width * 0.42],
              [x + nx * lift * 0.501, py + ny * lift * 0.501, z + r * 0.544, width * 0.613, width * 0.277],
              [x + nx * lift, py + ny * lift, z + r * (0.97 + 0.16 * Math.sin(row * 3.9 + line)), 0.001],
            ],
            root,
            {
              sides: 7,
              steps: 2,
              up: vec(nx, ny, 0),
              shade: (t, angle) => 0.441 + t * 0.669 + 0.213 * Math.cos(angle * 4),
            },
          )
          if (line === 0 && !saddle && row % 2 === 0) {
            b.crystal.sweep(
              [
                [x, py, z, scale * 0.604],
                [x + nx * lift, py + ny * lift, z + 0.341 * r, scale * 0.531],
                [x + nx * lift * 1.891, py + ny * lift * 1.97, z + r, 0.001],
              ],
              root,
              { sides: 5, steps: 2 },
            )
          }
        }
      }
      if (z < 2.84) {
        // Curving ventral fissures with fine cracks running between scales.
        const rim: Knot[] = []
        for (let i = -8; i <= 8; i++) {
          const t = i * 0.149
          const pz = z + 0.086 * Math.cos(t * 3.5) + 0.037 * Math.sin(row * 4.6 + i * 1.827)
          const [, py, , w, h] = profile(pz)
          const thickness = (0.011 + 0.008 * Math.sin(i * 1.7 + row)) * Math.cos(t * 1.24)
          rim.push([w * Math.sin(t) * 1.018, py - h * Math.cos(t) * 1.018, pz, thickness])
        }
        b.light.sweep(rim, root, { sides: 4, steps: 1 })
        for (const s of sides) {
          const vein: Knot[] = []
          for (let i = 0; i <= 6; i++) {
            const pz = z + i * r * 0.103
            const [, py, , w, h] = profile(pz)
            const t = s * (0.644 + 0.258 * Math.sin(i * 0.634 + row * 1.9) + 0.071 * Math.sin(i * 3.68))
            vein.push([w * Math.sin(t) * 1.02, py - h * Math.cos(t) * 1.02, pz, 0.01 + 0.003 * Math.cos(i * 3)])
          }
          b.light.sweep(vein, root, { sides: 4, steps: 1 })
        }
      }
      z += Math.max(0.266, r * 0.58)
    }
    for (const s of sides) {
      for (let i = 0; i < 3; i++) {
        const z = 10.394 + i * 0.302,
          y = profile(z)[1]
        const fluke: Knot[] = [
          [0, y, z, 0.101],
          [s * 0.191, y + 0.18, z + 0.42, 0.159, 0.06],
          [s * (0.47 - 0.096 * i), y + 0.42 + i * 0.049, z + 0.893, 0.092, 0.043],
          [s * (0.442 - 0.083 * i), y + 0.64 + i * 0.061, z + 1.329, 0.001],
        ]
        b.horn.sweep(fluke, weight(z), { sides: 7, steps: 3, shade: t => 0.341 + t })
        fluke[3][0] *= 1.64
        fluke[3][1] += 0.29
        b.crystal.sweep(fluke, weight(z), { sides: 5, steps: 2 })
      }
      this.legs.push(leg(s, true, rig, b), leg(s, false, rig, b))
    }
  }

  update({ time, phase, bank, pitch, ground, breath, attack, speed, strength }: Pose) {
    const airborne = 1 - ground
    const lash = Math.sin(attack * Math.PI * 2) * Math.sin(attack * Math.PI)
    const wave = 0.008 * Math.sin(1.64 * time)
    for (const [i, joint] of this.neck.entries()) {
      const extension = (i - 3.5) * 0.019 * ground
      joint.rotation.set(
        wave + 0.016 * Math.sin(phase - i * 0.244) * strength - extension - 0.017 * breath - 0.021 * pitch,
        0.071 * bank + 0.012 * Math.sin(1.16 * time - 0.19 * i) * (1 - breath),
        -0.019 * bank,
      )
    }
    this.skull.head.rotation.set(-0.084 * ground - 0.051 * breath - wave * 4, 0.096 * bank, -0.213 * bank)
    this.skull.jaw.rotation.x =
      -0.059 - 0.488 * breath - 0.042 * Math.sin(time * 2.73) - 0.172 * Math.sin(attack * Math.PI)
    this.skull.tongue.rotation.x = 0.063 * Math.sin(time * 7.1) + 0.246 * breath
    for (const [i, joint] of this.tail.entries()) {
      const t = i / this.tail.length
      const delay = time * 2.14 - i * 0.286
      joint.rotation.set(
        Math.cos(delay * 0.832) * 0.018 +
          0.009 * Math.sin(phase - i * 0.267) * strength +
          (0.049 * Math.cos(Math.PI * t) + 0.009) * ground +
          0.02 * pitch,
        0.033 * Math.sin(delay) - 0.059 * bank * (1 - t) + lash * (0.17 + 0.097 * Math.sin(i * 0.29)),
        0,
      )
    }
    for (const { thigh, shank, ankle, digits, fore, s } of this.legs) {
      const step =
        Math.sin(time * 5.83 + (s * (fore ? 1 : -1) > 0 ? 0 : Math.PI)) *
        ground *
        Math.min(1, Math.abs(speed) / 6)
      const tuck = (fore ? -0.715 : -0.961) * airborne + (fore ? 0.69 : 0) * Math.sin(attack * Math.PI)
      thigh.rotation.x = tuck + 0.413 * step + airborne * 0.044 * Math.sin(phase + s)
      thigh.rotation.z = s * (0.082 * airborne + 0.127 * Math.max(0, step))
      shank.rotation.x = (fore ? 0.472 : -0.175) * airborne - 0.303 * Math.max(0, step)
      ankle.rotation.x = -0.383 * airborne - step * 0.124
      for (const [i, digit] of digits.entries())
        digit.rotation.x = -airborne * (0.63 + 0.115 * Math.sin(phase + s + i))
    }
  }
}
