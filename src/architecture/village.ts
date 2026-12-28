import { basin, stair } from './interior'
import { household } from './household'
import { ASH, DARK, GOLD, IRON, PALE, TAU, WALNUT, type Finish, type Mason, type Point } from './geometry'
import { door, merlons, panel, passage, windowBay } from './details'

function barrel(m: Mason, x: number, y: number, z: number, r = 0.48) {
  const n = m.near ? 20 : 10
  m.lathe(
    x,
    y,
    z,
    [
      [r * 0.83, 0],
      [r * 0.932, 0.47 * r],
      [r, 1.18 * r],
      [r * 0.932, 1.89 * r],
      [r * 0.83, 2.36 * r],
    ],
    'oak',
    n,
  )
  for (const k of [0.16, 0.94, 2]) {
    const width = r * (k === 0.94 ? 1.015 : 0.928)
    m.drum(x, y + k * r, z, width, r * 0.126, IRON, n)
    if (m.near) m.drum(x, y + (k + 0.09) * r, z, width + r * 0.009, 0.02 * r, 0x736356, n)
  }
  if (m.near)
    m.lathe(
      x,
      y,
      z,
      [
        [0.83 * r, 2.34 * r],
        [0.828 * r, 2.46 * r],
        [0.746 * r, 2.47 * r],
        [0.735 * r, 2.35 * r],
      ],
      WALNUT,
      n,
      false,
    )
}

export function jar(m: Mason, x: number, y: number, z: number, r: number, finish: Finish = 0xd7824b) {
  const h = r * 3.1
  const detail = m.near && r > 0.33
  const n = detail ? 24 : 12
  const profile = (
    [
      [0.44, 0],
      [0.475, 0.046],
      [0.506, 0.103],
      [0.746, 0.226],
      [0.932, 0.367],
      [1, 0.5],
      [0.964, 0.608],
      [0.865, 0.688],
      [0.57, 0.78],
      [0.401, 0.843],
      [0.344, 0.911],
      [0.367, 0.961],
      [0.425, 0.969],
      [0.43, 0.99],
      [0.381, 1],
      [0.303, 1],
      [0.29, 0.947],
    ] as [number, number][]
  ).map(([a, b]): [number, number] => [a * r, b * h])
  m.lathe(x, y, z, profile, finish, n, false, 0, true)
  m.drum(x, y + h * 0.904, z, r * 0.32, 0.01, DARK, n)
  if (!detail) return
  // A glazed slip band is thrown with the clay. The handles join the
  // shoulder to the neck and stay open so the wall is visible behind them.
  m.lathe(
    x,
    y,
    z,
    [
      [1.008 * r, h * 0.478],
      [1.009 * r, h * 0.515],
      [r * 0.969, h * 0.605],
    ],
    ['girih', 0xc4c3ac],
    n,
    false,
    0,
    true,
  )
  for (const side of [-1, 1]) {
    const point = (i: number, j: number): Point => {
      const f = i / 10,
        theta = (TAU * j) / 6,
        shape = f * Math.PI
      const u = 0.32 + 0.536 * f + 0.365 * Math.sin(shape)
      const v = 2.808 - 0.746 * f + 0.146 * Math.sin(2.1 * shape)
      const tangent = Math.atan2(-0.746 + 0.96 * Math.cos(2.1 * shape), 0.536 + 1.146 * Math.cos(shape))
      const radial = 0.073 * Math.cos(theta)
      return [
        x + side * r * (u + radial * Math.sin(tangent)),
        y + r * (v - radial * Math.cos(tangent)),
        z + side * r * 0.082 * Math.sin(theta),
      ]
    }
    for (let i = 0; i < 10; i++)
      for (let j = 0; j < 6; j++)
        m.face(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), finish)
  }
}

export function rug(m: Mason, x: number, y: number, z: number, w: number, d: number, color: number) {
  m.block(x, y, z, w, 0.03, d, ['stripe', color])
  for (const s of [-1, 1]) {
    m.block(x, y + 0.03, z + s * d * 0.43, w, 0.017, 0.38, 'girih')
    m.block(x + s * w * 0.455, y + 0.03, z, 0.12, 0.022, d, GOLD)
  }
}

function coping(m: Mason, width: number, depth: number, roof: number) {
  m.block(0, roof - 0.53, 0, width + 0.39, 0.32, depth + 0.39, ASH)
  m.block(0, roof - 0.21, 0, width - 0.5, 0.21, depth - 0.5, ['smooth', 0x5d5145])
  // A continuous oak joist runs between opposite walls. Its exposed ends
  // are the same member visible through the arch and in a falling roof.
  const count = Math.ceil(width / (m.near ? 0.98 : 1.41))
  for (let i = 0; i < count; i++)
    m.block(width * ((i + 0.5) / count - 0.5), roof - 0.81, 0, 0.22, 0.28, depth + 0.91, WALNUT)
  for (const s of [-1, 1]) {
    m.block(0, roof - 0.25, (s * (depth - 0.33)) / 2, width, 0.63, 0.34, 'plaster')
    m.block((s * (width - 0.33)) / 2, roof - 0.25, 0, 0.34, 0.63, depth - 0.68, 'plaster')
  }
}

function homeInterior(m: Mason) {
  const honey: Finish = ['ashlar', 0xffefc9]
  m.block(0, 0.13, -6.06, 14.45, 5.34, 0.45, honey)
  for (const s of [-1, 1]) m.block(7.01 * s, 0.13, -2.45, 0.43, 5.34, 6.77, honey)
  const front = (l: number, r: number) => m.block((l + r) / 2, 0.13, 1.16, r - l, 5.34, 0.45, honey)
  front(-7.225, -1.485)
  front(0.525, 1.535)
  front(2.685, 3.375)
  front(4.525, 5.215)
  front(6.365, 7.225)
  for (const x of [2.11, 3.95, 5.79]) {
    m.block(x, 0.13, 1.16, 1.15, 1.7, 0.45, honey)
    m.at(x, 1.83, 1.16, 0, () => {
      passage(m, 1.15, 2.31, 3.64, 0.45, 0.95)
      for (const s of [-1, 0, 1]) m.block(s * 0.31, 0, 0.08, 0.061, 2.12, 0.09, WALNUT)
      m.block(0, 0.99, 0.06, 1.17, 0.081, 0.12, WALNUT)
      m.block(0, -0.12, 0.07, 1.54, 0.16, 0.72, PALE)
    })
  }
  m.at(-0.48, 0.13, 1.16, 0, () => {
    passage(m, 2.01, 3.51, 5.34, 0.45)
    for (const s of [-1, 1])
      m.at(s * 1.005, 0, -0.15, -s * 1.22, () => {
        m.block(-s * 0.484, 0, 0, 0.97, 2.05, 0.14, 'oak')
        for (const y of [0.19, 1.04, 1.85]) m.block(-s * 0.48, y, 0.08, 0.96, 0.081, 0.064, IRON)
      })
  })
  // A vaulted partition and a half-depth sleeping loft leave the rafters
  // exposed over the reception room. Cross beams bear on solid stone piers.
  m.at(-2.68, 0.13, -2.45, Math.PI / 2, () => {
    passage(m, 2.16, 3.31, 5.34, 0.41)
    for (const s of [-1, 1]) m.block(s * 2.234, 0, 0, 2.31, 5.34, 0.41, honey)
  })
  m.block(2.14, 2.92, -4.63, 9.47, 0.23, 2.51, 'oak')
  m.block(2.14, 2.63, -3.45, 9.53, 0.29, 0.29, WALNUT)
  for (const x of [-2.41, 1.62, 6.68]) m.block(x, 0.13, -3.45, 0.21, 2.5, 0.21, WALNUT)
  m.block(2.14, 4.96, -1.76, 9.54, 0.23, 0.3, WALNUT)
  // Side annex opens onto the court rather than through the garden wall.
  m.block(-7.02, 0.13, 3.26, 0.41, 4.15, 3.75, honey)
  m.block(-5.47, 0.13, 5.14, 3.51, 4.15, 0.41, honey)
  m.at(-3.92, 0.13, 3.16, Math.PI / 2, () => {
    passage(m, 1.46, 2.81, 4.15, 0.41)
    for (const s of [-1, 1]) m.block(s * 1.253, 0, 0, 1.045, 4.15, 0.41, honey)
  })
  if (!m.near) return
  rug(m, 1.66, 0.136, -1.41, 6.38, 2.94, 0x813933)
  m.block(3.75, 0.14, -4.7, 4.61, 0.51, 1.22, 'oak')
  m.block(3.75, 0.65, -4.7, 4.68, 0.23, 1.26, ['stripe', 0x5a7972])
  m.block(2.86, 3.15, -3.45, 7.44, 0.86, 0.077, ['stripe', 0x88634c])
  m.block(2.86, 4, -3.45, 7.51, 0.11, 0.12, WALNUT)
  for (let i = 0; i < 5; i++) m.block(-1.36, 0.48 + i * 0.52, -3.02, 0.86, 0.09, 0.12, WALNUT)
  for (const x of [-1.79, -0.93]) m.block(x, 0.13, -3.02, 0.11, 3.22, 0.14, 'oak')
  jar(m, 0.32, 0.14, -4.56, 0.56)
  jar(m, 0.83, 0.14, -3.71, 0.35, 0x407772)
  barrel(m, -6.07, 0.14, 3.19)
  for (const x of [0.42, 4.26]) {
    m.block(x, 4.71, -3.45, 0.063, 0.76, 0.064, IRON)
    m.drum(x, 4.31, -3.45, 0.17, 0.41, 0xffad4e, 6, 0.11)
    m.drum(x, 4.71, -3.45, 0.21, 0.11, IRON, 6, 0.11)
  }
}

export function house(m: Mason, style = 0) {
  m.block(0, -3.8, 0, 14.92, 3.93, 12.98, ASH)
  household(m, style)
  if (m.far) {
    m.block(0, 0.13, -2.45, 14.45, 5.87, 7.67)
    m.block(-5.47, 0.13, 3.11, 3.51, 4.68, 4.47)
    return
  }

  homeInterior(m)
  m.at(0, 0, -2.45, 0, () => coping(m, 14.45, 7.67, 6))
  m.at(-5.47, 0, 3.11, 0, () => coping(m, 3.51, 4.47, 4.81))
  for (const s of [-1, 1]) {
    m.block(s * 7.06, 0.13, 3.83, 0.34, 2.18, 5.05)
    m.block(s * 4.14, 0.13, 6.22, 6.14, 2.1, 0.35)
    m.at(s * 7.24, 0, -2.45, (s * Math.PI) / 2, () => windowBay(m, 0, 2.11, 0, 1.12, 2.29, true))
  }
  m.at(0, 0.13, 6.21, 0, () => {
    passage(m, 2.09, 3.5, 4.04, 0.85)
    for (const s of [-1, 1]) m.block(s * 1.32, 0, 0, 0.55, 4.04, 0.85)
  })
  m.at(0, 0, -6.29, Math.PI, () => {
    for (let i = -1; i <= 1; i++) windowBay(m, i * 4.98, 2, 0, 1.16, 2.42)
  })

  if (m.near) {
    rug(m, 4, 0.15, 3.21, 4.52, 2.85, 0x993131)
    jar(m, -2.54, 0.13, 2.14, 0.5)
    jar(m, -2.71, 0.13, 3.15, 0.34, 0x6a9f99)
    jar(m, 5.73, 6, -2.12, 0.45)
    for (let i = 0; i < 3; i++) barrel(m, -5.43, 4.81, 1.87 + i * 1.05, 0.37)
    for (let i = 0; i < 2; i++) m.block(-3.01 + i * 0.94, 0.15, 5, 0.14, 5.3, 0.14, 'oak')
    for (let i = 0; i < 11; i++) m.block(-2.54, 0.49 + i * 0.43, 5, 0.98, 0.11, 0.14, WALNUT)
  }
}

export function caravanserai(m: Mason, teeth: Mason) {
  m.block(0, -5, 0, 59.2, 5.21, 47.4, ASH)
  for (const s of [-1, 1]) {
    m.block(s * 24.5, 0.21, 0, 9.4, 10.79, 46)
    m.block(s * 12.17, 0.21, 18.45, 15.26, 10.79, 9)
  }
  m.block(0, 0.21, -18.45, 39.6, 10.79, 9)
  m.at(0, 0.21, 18.45, 0, () => passage(m, 9.08, 10.41, 14.1, 9))
  if (m.far) return

  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      m.drum(25.75 * s, -2, 19.77 * t, 4.15, 14.7, 'ashlar', 12, 3.74)
      m.drum(25.75 * s, 11.55, 19.77 * t, 4, 1, 'relief', 12)
      m.drum(25.75 * s, 12.64, 19.77 * t, 2.34, 1.1, PALE, 12, 1.21)
      m.drum(25.75 * s, 13.74, 19.77 * t, 1.21, 0.56, PALE, 12, 0.06)
    }
    m.block(s * 5.74, 0.21, 18.45, 2.4, 14.09, 9.22, 'ashlar')
    m.block(s * 6.63, 0.21, 23.19, 0.62, 13.59, 0.66, PALE)
    m.block(s * 29.19, 10.38, 0, 0.7, 0.97, 41.66, 'relief')
    teeth.at(s * 28.82, 11.31, 0, (s * Math.PI) / 2, () => merlons(teeth, 35.67, 1, 0.74, 13))
    teeth.at(0, 11, s * 22.48, s > 0 ? 0 : Math.PI, () => {
      for (const side of [-1, 1]) teeth.at(side * 14.76, 0, 0, 0, () => merlons(teeth, 15, 1, 0.74, 6))
    })
    m.at(s * 29.22, 0, 0, (s * Math.PI) / 2, () => {
      for (let i = -2; i <= 2; i++) windowBay(m, i * 6.7, 5.25, 0, 0.73, 2.42)
    })
    m.at(s * 19.8, 0.21, 0, (-s * Math.PI) / 2, () => {
      for (let i = -1; i <= 1; i++) cell(m, i * 8.42)
    })
    m.at(0, 0.21, s * 13.95, s > 0 ? Math.PI : 0, () => {
      for (const j of [-2, -1, 1, 2]) cell(m, j * 7.46)
      if (s < 0) cell(m, 0)
    })
    for (let i = 0; i < 3; i++) windowBay(m, s * (10 + 4.7 * i), 4.54, 22.97, 0.84, 2.94)
  }
  m.block(0, 13, 23.14, 13.34, 1, 0.54, 'girih')
  m.block(0, 14.3, 18.45, 14.85, 0.59, 9.86, PALE)
  m.at(0, 0, -23.06, Math.PI, () => {
    for (let i = -3; i <= 3; i++) windowBay(m, i * 5.52, 5.48, 0, 0.84, 2.82)
  })
  well(m, 0, 0.21, 0)
  if (m.near) {
    for (let i = 0; i < 5; i++) {
      barrel(m, i * 1.1 + 5.87, 0.21, -9.63)
      jar(m, -9.23 + i * 1.1, 0.21, 10.03, 0.38 + i * 0.046)
    }
    rug(m, -12.9, 0.21, -1.44, 5.27, 7.31, 0xb25243)
    rug(m, 12.9, 0.21, 1.44, 5.27, 7.31, 0x1e686c)
  }
}

function cell(m: Mason, x: number) {
  m.at(x, 0, 0, 0, () => {
    panel(m, 5.97, 7.65, 0.07, m.near ? ['ashlar', 0x907961] : 0x3b291f, m.near ? 0 : 0.48)
    if (m.near) {
      m.at(0, 0.32, 0.14, 0, () => door(m, 3.07, 5.07, 0, false))
      m.at(0, 0.32, 0.92, 0, () => passage(m, 5.72, 6.92, 7.8, 1.13))
      m.block(0, 0, 0.78, 6.08, 0.32, 1.7, PALE)
      m.block(0, 8.12, 0.62, 7.58, 0.61, 1.5, 'relief')
      for (const s of [-1, 1]) m.block(s * 3.22, 0, 0.72, 0.72, 8.12, 1.33)
    }
  })
}

export function well(m: Mason, x: number, y: number, z: number) {
  m.lathe(
    x,
    y,
    z,
    [
      [1.96, 0],
      [1.76, 1.11],
    ],
    'ashlar',
    16,
    false,
  )
  m.lathe(
    x,
    y,
    z,
    [
      [1.96, 1.11],
      [1.96, 1.38],
      [1.89, 1.48],
      [1.31, 1.48],
      [1.26, 1.38],
    ],
    PALE,
    16,
    false,
  )
  m.lathe(
    x,
    y,
    z,
    [
      [1.26, 0],
      [1.26, 1.39],
    ],
    ['ashlar', 0x76634d],
    16,
    false,
  )
  m.drum(x, y + 0.18, z, 1.27, 0.02, 0x294e52, 16)
  for (const s of [-1, 1]) m.block(x + s * 1.64, y + 1.39, z, 0.23, 2.76, 0.29, WALNUT)
  m.block(x, y + 3.91, z, 4.27, 0.26, 0.42, 'oak')
  if (m.near) {
    m.drum(x, y + 2.19, z, 0.04, 1.52, WALNUT, 6)
    m.drum(x, y + 1.81, z, 0.28, 0.46, 'oak', 10, 0.33)
    m.drum(x, y + 2.24, z, 0.35, 0.071, IRON, 10)
    m.drum(x, y + 2.31, z, 0.27, 0.016, DARK, 10)
    for (const s of [-1, 1]) m.beam(x + s * 1.64, y + 3.17, x + s * 0.91, y + 3.95, z, 0.18, 0.25, WALNUT)
    for (let i = -2; i <= 2; i++) m.block(x + i * 0.09, y + 3.82, z, 0.069, 0.42, 0.46, 0xb18652)
    m.at(x + 1.83, y + 3.99, z, Math.PI / 2, () => m.beam(0, 0, 0.37, -0.68, 0, 0.14, 0.18, IRON))
    m.block(x + 2.1, y + 3.24, z - 0.37, 0.59, 0.14, 0.14, WALNUT)
  }
}

// Turned brass spout, wall rosette, and a recessed opening in the tip.
function spout(m: Mason, x: number) {
  const n = m.near ? 28 : 12
  const rings = [
    [-6.621, 0.274],
    [-6.56, 0.295],
    [-6.54, 0.292],
    [-6.517, 0.242],
    [-6.51, 0.198],
    [-6.534, 0.17],
    [-6.53, 0.147],
    [-6.42, 0.131],
    [-6.405, 0.098],
    [-6.41, 0.077],
    [-6.194, 0.058],
    [-6.154, 0.082],
    [-6.11, 0.083],
    [-6.097, 0.065],
    [-6.035, 0.064],
    [-6.015, 0.052],
    [-6.015, 0.041],
    [-6.087, 0.041],
  ]
  for (let j = 0; j < rings.length - 1; j++) {
    const xy = (u: number, k: number): Point => {
      const theta = (TAU * u) / n
      const [z, rad] = rings[k]
      const r = rad * (k < 5 ? 1 + 0.072 * Math.cos(theta * 8) : 1)
      return [
        x + r * Math.cos(theta),
        basin + 1.18 + r * Math.sin(theta) - 0.047 * Math.max(0, (z + 6.43) / 0.42),
        z,
      ]
    }
    for (let i = 0; i < n; i++)
      m.face(
        xy(i, j),
        xy(i + 1, j),
        xy(i + 1, j + 1),
        xy(i, j + 1),
        j === 16 ? DARK : j === 4 || j === 8 ? IRON : GOLD,
      )
  }
}

export function ovdan(m: Mason) {
  const floor = basin - 0.55
  // The stair runs through the forecourt, below the gateway and into the
  // vaulted reservoir. The retaining masonry overlaps the terrain cut.
  m.block(0, floor, -4.07, 10.64, 0.55, 6.12, ASH)
  m.block(0, 3.43, -4.09, 10.64, 0.41, 6.18)
  m.block(0, floor, -6.91, 10.64, 3.43 - floor, 0.54, ASH)
  for (const s of [-1, 1]) {
    m.block(s * 5.04, floor, -3.82, 0.56, 3.43 - floor, 5.64)
    m.block(s * 3.47, floor, -1.36, 3.26, 3.43 - floor, 0.72)
    m.block(s * 2.95, floor, 0.62, 1.6, 7.01 - floor, 3.52)
    m.block(s * 2.48, floor, 4.58, 0.7, 0.68 - floor, 5.01, ASH)
    m.block(s * 2.48, 0.68, 4.58, 0.86, 0.17, 5.16, PALE, 0.035)
  }
  m.at(0, 1.37, 0.62, 0, () => passage(m, 4.3, 4.76, 5.64, 3.52))
  m.at(0, basin, -1.36, 0, () => passage(m, 3.68, 5.09, 3.43 - basin, 0.72, 1.44))
  for (let i = 0; i < stair.count; i++) {
    const z = stair.entry - (i + 0.5) * stair.tread
    const w = i > 17 ? 3.73 : 4.33,
      top = 0.006 - i * stair.rise
    m.block(0, floor, z, w, top - floor, stair.tread, i % 2 ? ASH : 'ashlar')
    if (m.near) m.block(0, top - 0.051, z - stair.tread * 0.5, w, 0.051, 0.054, PALE, 0.006)
  }
  m.drum(0, 3.78, -4.11, 2.84, 2.44, 'ashlar', 8)
  m.lathe(
    0,
    6.22,
    -4.11,
    [
      [2.83, 0],
      [2.38, 0.88],
      [1.4, 1.62],
      [0, 1.93],
    ],
    'ashlar',
    m.far ? 8 : 16,
  )
  if (m.far) return
  m.block(0, 7, 0.62, 8.05, 0.46, 4, 'girih')
  m.drum(0, 5.73, -4.11, 2.94, 0.49, 'girih', 8)
  m.around(0, 4, -4.11, 2.69, 8, () => windowBay(m, 0, 0, 0, 0.58, 1.43), Math.PI / 8)
  // Limestone trough, ceramic lip and three spouts.
  m.block(0, basin, stair.pool, 8.16, 0.49, 0.22, ['girih', 0x89c0c7])
  m.block(0, basin + 0.49, stair.pool, 8.24, 0.097, 0.32, PALE, 0.022)
  m.block(0, basin, -5.68, 7.89, 0.401, 1.91, 0x246575)
  m.block(0, basin + 0.82, -6.599, 9.66, 0.61, 0.09, ['girih', 0x69a6bc])
  for (const s of [-1, 1]) {
    m.block(s * 4.03, basin, -5.64, 0.19, 0.57, 2.02, PALE)
    m.block(s * 1.92, -0.78, -0.6, 0.59, 0.145, 0.35, IRON)
    m.lathe(
      s * 1.76,
      -0.65,
      -0.6,
      [
        [0.12, 0],
        [0.23, 0.16],
        [0.21, 0.19],
        [0.11, 0.15],
      ],
      IRON,
      10,
    )
    m.drum(s * 4.15, basin, -3.97, 0.27, 3.43 - basin, 'ashlar', 12)
    m.drum(s * 4.15, basin, -3.97, 0.4, 0.52, 'relief', 12)
  }
  for (const x of [-2.56, 0, 2.56]) {
    m.at(x, basin + 0.01, -6.53, 0, () => passage(m, 1.9, 3.61, 4.12, 0.36, 0.98))
    for (const s of [-1, 1]) m.block(x + s * 1.12, basin, -6.53, 0.34, 4.13, 0.37, PALE)
    spout(m, x)
  }
  m.drum(-4.11, -1.83, 4.74, 2.13, 1.99, ASH, 16)
  well(m, -4.11, 0.16, 4.74)
}

function awning(m: Mason, x: number, front: number, width: number, color: number) {
  const cloth: Finish = ['stripe', color]
  const n = m.far ? 1 : m.near ? 16 : 5
  function profile(i: number) {
    const t = i / n
    return { x: x + (t - 0.5) * width, dip: Math.sin(t * Math.PI) * 0.43 + 0.072 * Math.sin(t * TAU * 6) }
  }
  for (let i = 0; i < n; i++) {
    const a = profile(i),
      b = profile(i + 1)
    const left: Point = [a.x, 3.82 - a.dip, front],
      right: Point = [b.x, 3.82 - b.dip, front]
    m.face(left, right, [b.x, 5 - b.dip, front - 6.61], [a.x, 5 - a.dip, front - 6.61], cloth, [
      i / n,
      0,
      (i + 1) / n,
      1,
    ])
    if (!m.far)
      m.face([a.x, 3.22 - a.dip, front], [b.x, 3.22 - b.dip, front], right, left, 'girih', [
        i / n,
        0,
        (i + 1) / n,
        1,
      ])
  }
  for (const s of [-1, 1]) {
    m.block(x + s * width * 0.472, 0, front - 0.14, 0.18, 4.06, 0.18, WALNUT)
    m.block(x + s * width * 0.472, 0, front - 6.48, 0.18, 5.23, 0.18, WALNUT)
  }
}

export function market(m: Mason) {
  marketRow(m, 0)
}

export function marketRow(m: Mason, variation: number) {
  m.block(0, -2, 0, 17.92, 2.11, 9.62, ASH)
  const colors = [
    [0xb03227, 0x26777a, 0xd18b2d],
    [0x964b36, 0xc28632, 0x813449],
    [0x33615a, 0x2f576f, 0xb86f39],
  ][variation]
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * 6
    const goods = (k + variation) % 3
    awning(m, x, 2.31, 5.86, colors[k])
    m.block(x, 0.11, 1.1, 5.24, 1.1, 1.72, 'oak')
    m.block(x, 0.11, -4.06, 5.59, 3.71, 0.11, ['stripe', colors[(k + 1) % 3]])
    if (m.far) continue
    rug(m, x, 0.118, 3.28, 4.94, 2.4, colors[k])
    m.block(x, 0.52, 1.98, 5.24, 0.57, 0.08, 'girih')
    if (!m.near) continue
    for (let j = 0; j < 5; j++) {
      const dx = x - 1.95 + 0.98 * j
      if (goods === 0) jar(m, dx, 1.21, 1.18, 0.24 + 0.1 * (j % 2))
      else {
        m.drum(dx, 1.22, 1.07, 0.36, 0.36, 'oak', 8, 0.47)
        m.drum(
          dx,
          1.57,
          1.07,
          0.44,
          0.32,
          [0xd63e24, 0xd8872e, 0xb087cb, 0x733c33, 0xeaad3a][(k + j) % 5],
          8,
          0.09,
        )
      }
    }
    barrel(m, x - 1.92, 0.11, -2.93)
    jar(m, x + 1.57, 0.11, -2.93, 0.56, 0x548887)
    jar(m, x + 0.53, 0.11, -2.93, 0.4)
  }
}

export function forge(m: Mason) {
  m.block(0, -3.5, 0, 12.86, 3.71, 9.94, ASH)
  m.block(0, 0.21, -3.84, 12.22, 4.97, 1.53)
  m.block(-4.02, 0.21, -1.37, 4.14, 1.42, 4.46)
  m.block(-4.02, 3.17, -1.37, 4.14, 2.94, 4.46, ASH, 1.28)
  m.block(-4.02, 6.11, -1.37, 1.58, 1.84, 1.9, ASH)
  m.block(-4.02, 7.95, -1.37, 1.98, 0.4, 2.29, 'relief')
  for (const s of [-1, 1]) m.block(-4.02 + 1.73 * s, 1.63, -1.37, 0.68, 1.54, 4.46, ASH)
  m.block(-4.02, 1.63, -1.46, 3.35, 1.54, 0.48, DARK)
  m.block(-4.02, 1.63, -0.36, 2.94, 0.16, 1.74, 0xff5226)
  awning(m, 2.24, 2.87, 7.59, 0xb67440)
  if (m.far) return

  m.drum(-1.22, 0.21, 2.66, 0.46, 1.04, 'oak', 10, 0.42)
  m.block(-1.22, 1.25, 2.66, 1.01, 0.39, 0.66, IRON, 0.13)
  m.block(-1.22, 1.64, 2.66, 1.38, 0.29, 0.72, IRON)
  m.beam(-0.71, 1.78, 0.02, 1.91, 2.66, 0.21, 0.44, IRON)
  m.block(2.82, 0.21, -1.78, 5.84, 1.2, 1.21, 'oak')
  m.block(3, 2.29, -2.77, 5.57, 0.22, 0.32, WALNUT)
  if (m.near) {
    for (let i = 0; i < 5; i++) {
      const x = i * 0.95 + 0.76
      m.block(x, 1.46, -2.52, 0.13, 1.87, 0.16, 0xbfc1bf)
      m.block(x, 3.33, -2.52, 0.52, 0.1, 0.2, GOLD)
      m.block(x, 3.43, -2.52, 0.1, 0.51, 0.13, WALNUT)
    }
    m.beam(-1.38, 2.03, 0.1, 2.68, 0.13, 0.41, 0.77, WALNUT)
    m.beam(-1.38, 2.03, 0.1, 1.57, 0.13, 0.41, 0.77, 'oak')
    barrel(m, 5.31, 0.21, 1.81)
    barrel(m, 4.17, 0.21, 2.94)
    for (let i = 0; i < 9; i++)
      m.drum(-5.13 + i * 0.28, 1.77, 0.04, 0.19, 0.06 + 0.2 * Math.sin(i) ** 2, 0xdb6c26, 6, 0.14)
  }
}

export function mill(m: Mason, wheel: Mason) {
  m.block(-1.02, -3.86, 0, 13.36, 10.55, 10.44)
  const peak = 10.6
  for (const s of [-1, 1]) {
    const a: Point = [-8.14, 6.22, s * 5.88]
    const b: Point = [6.11, 6.22, s * 5.88]
    const top: Point = [-1.02 + 6.68 * s, peak, 0]
    m.face(a, b, [6.11, peak, 0], [-8.14, peak, 0], 'slate')
    m.face([top[0], 6.69, -5.22], [top[0], 6.69, 5.22], top, top, 'oak')
    if (m.far) continue
    m.block(-1.02, 6.11, s * 5.82, 14.24, 0.24, 0.28, 'oak')
    m.at(-1.02 + s * 7.05, 0, 0, (s * Math.PI) / 2, () => {
      for (const t of [-1, 1]) m.beam(5.82 * t, 6.14, 0, peak, 0, 0.27, 0.37, WALNUT)
      for (let i = -1; i <= 1; i++) m.block(i * 2, 6.82, -0.29, 0.22, 3.67 - Math.abs(i) * 1.5, 0.19, WALNUT)
    })
    m.at(-1.02, 0, 5.23 * s, s > 0 ? 0 : Math.PI, () => {
      for (const t of [-1, 1]) windowBay(m, t * 4.33, 1.97, 0, 1.32, 2.11, true)
      door(m, 2.11, 3.87, 0.12, false)
      m.block(0, 3.86, 0, 2.59, 0.28, 0.37, WALNUT)
    })
  }
  m.block(-1.02, peak - 0.08, 0, 14.58, 0.23, 0.35, 'oak')
  m.block(-5.28, 5.2, -2.32, 1.13, 5.72, 1.29, ASH)
  m.block(-5.28, 10.92, -2.32, 1.36, 0.32, 1.51, PALE)
  if (m.far) return
  m.block(5.96, 2.65, 0, 2.87, 0.65, 0.65, WALNUT)
  if (m.near) {
    barrel(m, -6.36, 0, 5.58)
    barrel(m, -5.4, 0, 5.61)
    for (let i = 0; i < 3; i++) m.block(-7.97, i * 0.77, 2.2, 0.81, 0.74, 1.44, ['stripe', 0xce9f4f])
  }

  // Local XY wheel, attached to the facade with a quarter turn at assembly.
  const n = m.near ? 20 : 12
  for (let i = 0; i < n; i++) {
    const a = (i * TAU) / n,
      b = ((i + 1) * TAU) / n
    const c = Math.cos(a),
      s = Math.sin(a)
    wheel.beam(2.57 * c, 2.57 * s, 3.08 * c, 3.08 * s, 0, 0.14, 1.66, 'oak')
    if (i % 2 === 0) wheel.beam(0, 0, 2.71 * c, 2.71 * s, 0, 0.19, 0.39, WALNUT)
    for (const side of [-1, 1]) {
      wheel.beam(2.63 * c, 2.63 * s, 2.63 * Math.cos(b), 2.63 * Math.sin(b), side * 0.72, 0.32, 0.23, WALNUT)
    }
  }
  wheel.block(0, -0.39, 0, 0.78, 0.78, 1.86, IRON)
}
