import * as THREE from 'three/webgpu'
import { Model, brass, darkOak, iron, oak, part, red, rope, teal, tiers } from './model'
import type { Point } from './model'
import { barrel } from './props'

function beam(z: number) {
  const f = z / 15
  return 0.175 + 3.87 * Math.pow(Math.max(0, 1 - f * f), 0.64) * (1 - 0.13 * f)
}

function deck(z: number) {
  const f = z / 15
  return 2.52 + (f < 0 ? 1.64 : 1.19) * f ** 4
}

function hull(side: number, z: number, h: number): Point {
  const x = side * beam(z) * (0.07 + 0.95 * Math.sin(h * Math.PI * 0.57))
  return [x, -1.35 + (deck(z) + 1.35) * h, z * (0.9 + 0.1 * h)]
}

function plankwork(m: Model, detailed: boolean) {
  const rows = detailed ? 13 : 4,
    segments = detailed ? 30 : 12
  const colors = [0x643b29, 0x78462e, 0x533126, 0x8a4f34, 0x7c4830]
  for (let j = 0; j < segments; j++) {
    const z0 = (j / segments) * 30 - 15
    const z1 = ((j + 1) / segments) * 30 - 15
    const left0 = hull(-1, z0, 1),
      right0 = hull(1, z0, 1)
    const left1 = hull(-1, z1, 1),
      right1 = hull(1, z1, 1)
    m.panel(left0, left1, right1, right0, 0xb37f4a)
    for (const d of [-1, 1]) {
      for (let i = 0; i < rows; i++) {
        const h = i / rows,
          k = (i + 1) / rows
        const color = i === rows - 1 ? teal : colors[i % colors.length]
        m.panel(hull(d, z0, h), hull(d, z0, k), hull(d, z1, k), hull(d, z1, h), color, 0.48 + 0.52 * k)
      }
      for (const h of detailed ? [0.483, 0.676, 0.842, 0.913, 1] : [1]) {
        m.tube(
          [hull(d, z0, h), hull(d, z1, h)],
          h === 0.913 ? 0.052 : 0.105,
          h === 0.913 || h === 1 ? brass : darkOak,
          detailed ? 6 : 4,
        )
      }
      if (!detailed) continue
      const a = hull(d, z0, 1),
        b = hull(d, z1, 1)
      m.tube([a, [a[0], a[1] + 0.78, a[2]]], 0.079, darkOak)
      m.tube(
        [
          [a[0], a[1] + 0.76, a[2]],
          [b[0], b[1] + 0.76, b[2]],
        ],
        0.073,
        oak,
      )
      m.tube(
        [
          [a[0], a[1] + 0.35, a[2]],
          [b[0], b[1] + 0.35, b[2]],
        ],
        0.029,
        rope,
        4,
      )
      if (j % 2 === 0) {
        const [x, y, z] = a
        m.oval([x + d * 0.141, y + 0.07, z], [0.23, 0.62, 0.62], j % 4 ? teal : red, 10)
        m.ring([x + d * 0.248, y + 0.07, z], 0.506, 0.043, brass, 'x', 12)
        m.oval([x + d * 0.364, y + 0.07, z], [0.107, 0.155, 0.155], brass, 8)
      }
    }
    if (detailed) {
      for (let i = 1; i < 16; i++) {
        const u = i / 8 - 1
        m.tube(
          [
            [u * right0[0], right0[1] + 0.008, z0],
            [u * right1[0], right1[1] + 0.008, z1],
          ],
          0.013,
          oak,
          3,
        )
      }
    }
  }
  for (const d of [-1, 1]) {
    m.tube(
      [
        [0, -1.11, d * 12.65],
        [0, 0.38, d * 14.17],
        [0, 3.27, d * 15],
        [0, 4.94, d * 15.75],
        [0, 5.87, d * 15.52],
      ],
      [0.41, 0.36, 0.315, 0.26, 0.103],
      darkOak,
      8,
    )
    m.oval([0, 5.871, d * 15.52], [0.221, 0.334, 0.221], brass, 7)
  }
}

function cable(m: Model, a: Point, b: Point, sag = 0.42, r = 0.035) {
  const pts: Point[] = []
  for (let j = 0; j <= 6; j++) {
    const u = j / 6
    pts.push([
      a[0] + (b[0] - a[0]) * u,
      a[1] + (b[1] - a[1]) * u - Math.sin(u * Math.PI) * sag,
      a[2] + (b[2] - a[2]) * u,
    ])
  }
  m.tube(pts, r, rope, 4)
}

// Main square sail is belled by the wind. Use the same curved parameterization
// for embroidery and seams, so all ornament follows the linen.
function sailPoint(u: number, v: number, lift = 0): Point {
  const wind = Math.sin(v * Math.PI) * (0.59 + 2.17 * Math.cos((Math.PI * u) / 2))
  return [
    u * (6.42 - 0.93 * v),
    6.34 + 11.88 * v - (1 - u * u) * (1 - v) * 0.836,
    1.785 - 2.23 * u + wind + lift,
  ]
}

function squareSail(m: Model, detailed: boolean) {
  const n = detailed ? 18 : 8
  for (let i = 0; i < n; i++) {
    const u = (i / n) * 2 - 1,
      u1 = ((i + 1) / n) * 2 - 1
    for (let j = 0; j < n; j++) {
      const v = j / n,
        v1 = (j + 1) / n
      const edge = !i || !j || i === n - 1 || j === n - 1
      const tint = edge ? red : i % 2 === 0 ? 0xf3deb1 : 0xf1d6a7
      m.panel(
        sailPoint(u, v),
        sailPoint(u1, v),
        sailPoint(u1, v1),
        sailPoint(u, v1),
        tint,
        0.93 + Math.sin(Math.PI * v) * 0.1,
      )
      if (!detailed) continue
      if (i === 1 || i === n - 1) {
        m.tube([sailPoint(u, v, 0.031), sailPoint(u, v1, 0.031)], 0.064, brass, 4)
      } else if (i % 2 === 0) {
        m.tube([sailPoint(u, v, 0.019), sailPoint(u, v1, 0.019)], 0.015, 0xb3885e, 3)
      }
      if (j === 1 || j === n - 1) {
        m.tube([sailPoint(u, v, 0.031), sailPoint(u1, v, 0.031)], 0.059, brass, 4)
      }
    }
  }
  if (!detailed) return
  for (const side of [-1, 1]) {
    const point = (a: number, r: number, offset = 0): Point =>
      sailPoint(Math.cos(a) * r, 0.49 + 0.49 * Math.sin(a) * r, side * (0.081 + offset))
    // Sixteen-rayed sunburst with a turquoise star at its center.
    for (let j = 0; j < 32; j++) {
      const a = (j * Math.PI) / 16,
        b = a + Math.PI / 16
      const tip = (k: number) => (k % 2 === 0 ? (k % 4 ? 0.512 : 0.634) : 0.336)
      m.panel(point(a, 0.25), point(a, tip(j)), point(b, tip(j + 1)), point(b, 0.25), red)
      m.panel(point(a, 0.161), point(a, 0.25), point(b, 0.25), point(b, 0.161), brass)
      m.tri(m.vertex(point(0, 0), teal), m.vertex(point(a, 0.161), teal), m.vertex(point(b, 0.161), teal))
      if (j % 2 === 0) {
        m.tri(
          m.vertex(point(a, 0.036, 0.035), brass),
          m.vertex(point(b, j % 4 ? 0.119 : 0.149, 0.035), brass),
          m.vertex(point(b + Math.PI / 16, 0.036, 0.035), brass),
        )
      }
    }
  }
}

function lateen(m: Model, detail: boolean) {
  const rows = detail ? 14 : 6
  const point = (u: number, v: number): Point => [
    2.07 * u - 1.23 * (1 - u) + Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 1.89,
    5.81 + u * 1.92 + v * (9.385 * u),
    -13.73 + u * 8.68 - 0.46 * v,
  ]
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < rows; j++) {
      const u = i / rows,
        v = j / rows,
        a = (i + 1) / rows,
        b = (j + 1) / rows
      m.panel(
        point(u, v),
        point(a, v),
        point(a, b),
        point(u, b),
        !j || j === rows - 1 || i === rows - 1 ? brass : i % 2 ? teal : 0x1b7173,
      )
    }
  }
  m.tube(
    [
      [-1.48, 5.43, -14.63],
      [2.283, 17.634, -4.861],
    ],
    0.108,
    darkOak,
    7,
  )
  cable(m, [-1.48, 5.43, -14.63], [0, 4.75, -15.64], 0.135)
  cable(m, [2.283, 17.634, -4.861], [0, 18.64, 1.35], 0.23)
  cable(m, [0, 14.73, -8.87], [2.283, 17.634, -4.861], 0.103)
  cable(m, [2.07, 7.73, -5.05], [3.23, 2.67, -6.21], 0.12)
}

function rig(m: Model, detail: boolean) {
  m.tube(
    [
      [0, 2.32, 1.35],
      [0, 17.34, 1.35],
      [0, 21.97, 1.35],
    ],
    [0.334, 0.218, 0.096],
    darkOak,
    9,
  )
  m.tube(
    [
      [0, 2.32, -8.87],
      [0, 14.83, -8.87],
    ],
    [0.222, 0.127],
    darkOak,
  )
  m.tube(
    [
      [-6.52, 18.28, 4.357],
      [6.52, 18.28, -0.765],
    ],
    [0.126, 0.126],
    oak,
    9,
  )
  squareSail(m, detail)
  lateen(m, detail)
  for (let j = 0; j < 6; j++) {
    const point = (i: number, top: boolean): Point => [
      i * 0.324,
      21.683 - (top ? 0 : 1.49 - i * 0.113) + 0.193 * Math.sin(i),
      1.35 - i * 0.707 + 0.251 * Math.sin(i),
    ]
    m.panel(point(j, true), point(j, false), point(j + 1, false), point(j + 1, true), j === 1 ? brass : red)
  }
  if (!detail) return
  m.lathe(
    0,
    1.35,
    [
      [18.61, 0.34],
      [18.92, 0.966],
      [19.65, 1.09],
    ],
    oak,
    12,
  )
  m.ring([0, 19.62, 1.35], 1.086, 0.09, darkOak)
  m.ring([0, 19.173, 1.35], 1.008, 0.059, brass)
  for (const d of [-1, 1]) {
    cable(m, [0, 20.18, 1.35], [0, 4.76, d * 15.72], 0.23, 0.053)
    cable(m, [0, 20.18, 1.35], [d * 6.395, 18.19, 1.785 - d * 2.454], 0.261, 0.041)
    cable(m, sailPoint(d, 0), [d * 3.73, 2.647, -3.21], 0.344, 0.035)
    cable(m, sailPoint(d, 0), [d * 3.183, 2.775, 6.831], 0.303, 0.035)
    for (const z of [-3.234, -1.878, -0.523]) {
      cable(m, [d * 0.19, 18.164, 1.35], [d * 3.925, 2.497, z], 0.11, 0.037)
    }
    for (let j = 1; j <= 22; j++) {
      const f = j / 25,
        y = 18.164 - 15.667 * f,
        x = d * (0.19 + f * 3.735)
      m.tube(
        [
          [x, y, 1.35 - f * 4.584],
          [x, y, 1.35 - f * 1.873],
        ],
        0.023,
        rope,
        3,
      )
    }
  }
}

function fittings(m: Model) {
  // Raised stern platform, deck cargo, oars, rudder and the bow weapon.
  m.box([0, 3.1, -9.889], [4.578, 1.43, 3.65], darkOak)
  m.box([0, 3.857, -9.889], [4.938, 0.194, 3.997], oak)
  for (let i = -2; i <= 2; i++) m.box([i * 0.814, 3.37, -8.038], [0.414, 0.33, 0.111], brass)
  m.beam([0, 4.101, -14.46], [0, -1.25, -16.682], 0.287, 1.042, darkOak)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) barrel(m, side * 2.96, 2.552, -4.831 + j * 1.32, 1.063)
    for (let i = -4; i <= 4; i++) {
      const z = i * 1.627,
        x = side * beam(z)
      m.tube(
        [
          [x * 0.72, 2.681, z],
          [x, 1.932, z - 0.046],
          [x + side * 2.825, 0.048, z - 1.147],
        ],
        [0.088, 0.112, 0.08],
        oak,
        5,
      )
      m.beam([x + side * 2.276, 0.436, z - 0.909], [x + side * 3.188, -0.17, z - 1.281], 0.299, 0.11, darkOak)
    }
    m.beam([0, 4.428, 11.82], [side * 2.07, 4.458, 10.52], 0.232, 0.138, oak)
    m.tube(
      [
        [side * 2.07, 4.458, 10.52],
        [0, 4.519, 8.928],
      ],
      0.034,
      rope,
    )
  }
  m.lathe(
    0,
    10.802,
    [
      [2.635, 1.085],
      [3.048, 1.085],
      [4.195, 0.284],
    ],
    darkOak,
    9,
  )
  m.box([0, 4.309, 10.781], [0.527, 0.312, 4.036], oak)
  m.tube(
    [
      [0, 4.537, 8.892],
      [0, 4.605, 12.637],
      [0, 4.617, 13.312],
    ],
    [0.086, 0.134, 0.011],
    iron,
  )
}

export function ship() {
  const near = new THREE.Group(),
    hullMesh = new Model(),
    sails = new Model(),
    far = new Model()
  plankwork(hullMesh, true)
  fittings(hullMesh)
  rig(sails, true)
  plankwork(far, false)
  rig(far, false)
  part(near, 'hull', hullMesh)
  part(near, 'sails', sails, [0, 2.518, 1.35])
  return tiers(near, far, 315)
}
