import { door, merlons, panel, passage, ring, windowBay } from './details'
import { ASH, DARK, GOLD, IRON, PALE, WALNUT, type Finish, type Mason, type Point } from './geometry'
import { bastions, gates, halls, homes, minarets, stalls, townEdge, walls } from './survey'
import { jar, marketRow } from './village'

const warm: Finish = ['ashlar', 0xf9dda7]
const weathered: Finish = ['ashlar', 0xb4a491]
const tar: Finish = ['smooth', 0x5d5145]
const stone: Finish[] = ['ashlar', warm, ['plaster', 0xf8deb8], ['ashlar', 0xebdbc7], ['plaster', 0xdbb888]]
const cloth = [0x982e2b, 0x3a7977, 0xba6528, 0x3d5369]
export const cityFires = [[10.5, 21.65, 77.5, 3.5] as const]

// Shallow, bevelled stone relief of two guarding lions and a horned bull.
// Silhouette coordinates are original local carvings on the gate plaque.
function arms(m: Mason) {
  const cut = (s: number, z: number, outline: [number, number][], color: Finish) => {
    const p: Point[] = outline.map(([x, y]) => [x * s, y, z])
    const [x, y] = outline.reduce(([x, y], [u, v]) => [x + u / outline.length, y + v / outline.length], [0, 0])
    const peak: Point = [x * s, y, z + 0.11]
    for (let i = 0; i < p.length; i++) {
      const a = p[i],
        b = p[(i + 1) % p.length]
      m.face(a, b, peak, peak, color)
    }
  }
  m.block(0, -1.48, 0, 9.65, 2.96, 0.38, ASH)
  m.block(0, -1.23, 0.17, 9.11, 2.46, 0.21, weathered)
  for (const s of [-1, 1]) {
    cut(
      s,
      0.29,
      [
        [0.02, -0.8],
        [0.31, -0.76],
        [0.61, 0.16],
        [0.46, 0.64],
        [0, 0.72],
      ],
      PALE,
    )
    cut(
      s,
      0.31,
      [
        [0.4, 0.24],
        [1.01, 0.61],
        [1.09, 1.1],
        [0.77, 0.81],
        [0.4, 0.7],
      ],
      PALE,
    )
    cut(
      s,
      0.29,
      [
        [1.58, -0.17],
        [2.4, -0.38],
        [3.29, -0.21],
        [3.59, 0.29],
        [2.77, 0.48],
        [2.15, 0.31],
      ],
      PALE,
    )
    cut(
      s,
      0.31,
      [
        [1.57, -0.16],
        [1.29, 0.42],
        [1.55, 0.96],
        [2.07, 0.88],
        [2.47, 0.08],
        [2.12, -0.36],
      ],
      PALE,
    )
    cut(
      s,
      0.43,
      [
        [1.2, 0.22],
        [1.53, 0.57],
        [1.85, 0.58],
        [1.88, 0.17],
        [1.53, 0.11],
      ],
      PALE,
    )
    cut(
      s,
      0.31,
      [
        [3.34, 0.28],
        [4.07, 0.37],
        [4.23, 0.94],
        [3.92, 0.63],
        [3.48, 0.57],
      ],
      PALE,
    )
    for (const [x, step] of [
      [1.69, -0.46],
      [2.14, 0.16],
      [2.97, -0.39],
      [3.48, 0.44],
    ]) {
      m.beam(x * s, -0.08, (x + step) * s, -0.86, 0.35, 0.2, 0.12, PALE)
      m.block((x + step - 0.09) * s, -0.94, 0.35, 0.38, 0.13, 0.14, PALE)
    }
    for (const [x, y] of [
      [0.27, 0.18],
      [1.58, 0.52],
    ])
      m.block(x * s, y, 0.46, 0.16, 0.08, 0.2, DARK)
  }
}

function gateway(m: Mason, teeth: Mason, gate: Mason) {
  for (const x of gates) {
    m.at(x, 0, 67.6, 0, () => passage(m, 15, 22, 28, 19.2))
    gate.at(x, -0.2, 69, 0, () => door(gate, 15.06, 22.28, 0, true))
    m.block(x, -2, 67.6, 15, 2.16, 19.2, ASH)
    if (m.far) continue
    m.at(x, 0, 77.24, 0, () => {
      ring(m, 18, 23.5, 0, 0.56, 'relief', 12.45)
      if (m.near) m.at(0, 25.26, 0.08, 0, () => arms(m))
      else m.block(0, 24, 0.09, 9.5, 2.6, 0.24, 'relief')
      for (const s of [-1, 1]) {
        m.block(s * 8.54, 0, 0.06, 1.04, 10.84, 0.63, warm)
        m.block(s * 8.54, 10.72, 0.06, 1.27, 0.62, 0.89, PALE)
        m.block(s * 8.54, 0, 0.08, 1.43, 2.34, 1.07, ASH, 0.21)
      }
    })
  }
  for (const x of [-10.25, 10.5, 31.25]) m.block(x, -5, 67.6, x === 10.5 ? 6 : 5.5, 33, 19.2)
  if (m.far) return
  m.block(10.5, 27.14, 67.6, 47.1, 0.86, 20.05, PALE)
  m.block(10.5, 26.81, 67.6, 47.08, 0.34, 19.8, 'relief')
  for (const z of [58.55, 76.64]) {
    m.block(10.5, 28, z, 47, 0.67, 1.05)
    teeth.at(10.5, 28.67, z, 0, () => merlons(teeth, 41, 1.66, 1.05, 15))
  }
  m.block(10.5, 0, 76.95, 2.14, 19.34, 1.34, warm, 0.38)
  m.block(10.5, 19.34, 76.95, 1.45, 1.22, 0.76, PALE, 0.34)
  m.block(10.5, 20.14, 77.19, 0.64, 0.35, 1.19, IRON)
  m.drum(10.5, 20.47, 77.5, 0.16, 0.43, IRON, 8)
  m.drum(10.5, 20.9, 77.5, 0.21, 0.7, IRON, 10, 0.49)
  m.drum(10.5, 21.6, 77.5, 0.41, 0.05, 0xff7122, 10)
}

function defenses(m: Mason, teeth: Mason) {
  for (const { x, z, yaw, length, height: h } of walls) {
    m.at(x, 0, z, yaw, () => {
      m.block(0, -6, 0, length, h + 6, 5.6)
      if (m.far) return
      m.block(0, -1, 0, length, 3.85, 6.84, ASH, 0.62)
      m.block(0, h - 0.42, 0, length, 0.42, 5.87, PALE)
      m.block(0, h, 2.21, length, 0.83, 1.11)
      m.block(0, h, -2.54, length, 0.53, 0.56)
      const slots = Math.ceil(length / 7)
      for (let i = 1; i < slots; i++) {
        const px = (i / slots - 0.5) * length
        windowBay(m, px, h - 4.7, 2.8, 0.43, 2.67)
        if (m.near) {
          m.block(px, h - 4.9, 2.85, 1.77, 0.23, 0.71, ASH)
          m.block(px, h - 1.19, 2.85, 0.39, 0.75, 0.75, ASH, -0.19)
        }
      }
    })
    if (!m.far)
      teeth.at(x, h + 0.83, z, yaw, () => {
        teeth.at(0, 0, 2.21, 0, () => merlons(teeth, length - 9, 1.5, 1.05, Math.round((length - 9) / 2.9)))
      })
  }
  for (const [x, z, r, h] of bastions) {
    const n = m.far ? 10 : m.near ? 32 : 16
    m.drum(x, -6, z, r, h + 6, 'ashlar', n, r - 0.63)
    if (m.far) continue
    m.drum(x, -1, z, r + 0.31, 3.87, ASH, n, r - 0.06)
    m.drum(x, h - 1.93, z, r - 0.54, 1.49, ASH, n, r - 0.01)
    m.drum(x, h - 0.45, z, r, 0.45, PALE, n)
    m.around(x, h, z, r - 0.57, 16, () => m.block(0, 0, 0, r * 0.38, 0.71, 1.03))
    teeth.around(x, h + 0.71, z, r - 0.57, 12, () => {
      teeth.block(0, 0, 0, r * 0.26, 1.53, 1.04)
      if (m.near) teeth.block(0, 1.53, 0, r * 0.27, 0.22, 1.14, PALE, 0.07)
    })
    m.around(x, h - 6.56, z, r - 0.43, 8, () => windowBay(m, 0, 0, 0, 0.52, 2.66))
    if (m.near) m.around(x, h - 2.94, z, r - 0.45, 16, () => m.block(0, 0, 0, 0.42, 1.41, 0.48, ASH, -0.16))
  }
}

function minaret(m: Mason, h: number) {
  const n = m.far ? 8 : m.near ? 28 : 14
  m.drum(0, 0, 0, 3.49, 7.3, ASH, 8, 3.07)
  m.drum(0, 7.3, 0, 3.07, h - 20.75, 'ashlar', n, 2.37)
  m.drum(0, h - 13.45, 0, 2.38, 3.45, warm, n, 3.5)
  m.drum(0, h - 10, 0, 2.04, 6.16, 'ashlar', n)
  if (h === 44) m.drum(0, h - 3.84, 0, 2.1, 3.84, ASH, n, 0.06)
  else
    m.lathe(
      0,
      h - 3.84,
      0,
      [
        [2.1, 0],
        [2.1, 0.71],
        [1.85, 1.67],
        [1.12, 2.81],
        [0.06, 3.84],
      ],
      'ashlar',
      n,
    )
  if (m.far) return
  m.drum(0, h - 10.42, 0, 3.55, 0.42, PALE, n)
  m.drum(0, h - 15.07, 0, 2.51, 0.94, 'relief', n)
  m.drum(0, h - 4.27, 0, 2.14, 0.52, 'relief', n)
  m.drum(0, h - 0.23, 0, 0.21, 1.33, GOLD, 8, 0.01)
  m.around(0, h - 10, 0, 3.26, 16, () => {
    m.block(0, 0, 0, 1.3, 0.74, 0.44, 'relief')
    if (m.near) {
      m.block(0, 0.74, 0, 1.36, 0.18, 0.51, PALE)
      m.block(0, -2.01, -0.24, 0.21, 1.44, 0.32, ASH, -0.23)
      m.block(0, -2.69, -0.62, 0.19, 1.22, 0.29, PALE, -0.24)
    }
  })
  m.around(0, h - 8.9, 0, 2.03, 8, () => windowBay(m, 0, 0, 0, 0.58, 3.53))
  if (m.near)
    for (let i = 0; i < 4; i++) {
      const a = i * 1.41,
        y = 9 + (i * (h - 26)) / 4,
        r = 3.12 - 0.15 * i
      m.at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => windowBay(m, 0, 0, 0, 0.44, 1.59))
    }
}

function dome(m: Mason, r: number) {
  const n = m.far ? 8 : m.near ? 28 : 16
  const rings = m.far ? 3 : m.near ? 10 : 5
  const profile: [number, number][] = [[r, 0]]
  for (let i = 0; i <= rings; i++) {
    const a = (i * Math.PI) / (2 * rings)
    profile.push([i === rings ? 0 : r * Math.cos(a), r * (0.3 + 0.86 * Math.sin(a))])
  }
  m.lathe(0, 0, 0, profile, 'ashlar', n, false)
  if (m.far) return
  m.drum(0, 0.21 * r, 0, r + 0.09, 0.08 * r, 'relief', n)
  if (r > 4) m.around(0, 0.03 * r, 0, r, 12, () => windowBay(m, 0, 0, 0, 0.43, 0.14 * r))
}

function hall(m: Mason, w: number, d: number, h: number, r: number) {
  m.block(0, -1, 0, w, h + 1, d)
  m.at(0, h, 0, 0, () => dome(m, r))
  if (m.far) return
  m.block(0, h - 1.38, 0, w + 0.26, 0.63, d + 0.26, 'relief')
  m.block(0, h - 0.64, 0, w + 0.57, 0.64, d + 0.57, PALE)
  if (r === 5) for (const x of [-7.41, 7.41]) for (const z of [-5, 5]) m.at(x, h, z, 0, () => dome(m, 2.71))
  m.at(0, 0, d / 2 + 0.05, 0, () => {
    panel(m, 5.9, h - 2.1, 0, DARK, 0.41, 'relief')
    m.block(0, h - 1.54, 0.11, 8.11, 0.68, 0.54, 'relief')
    for (const s of [-1, 1]) {
      m.block(s * 3.77, 0, 0.14, 0.57, h - 1.54, 0.47, PALE)
      windowBay(m, s * w * 0.34, 2.53, 0, 1.82, h * 0.42, true)
    }
    if (m.near) door(m, 3.13, 5.2, 0.06, true)
  })
  for (const s of [-1, 1])
    m.at((s * w) / 2, 0, 0, (s * Math.PI) / 2, () => {
      for (const k of [-1, 0, 1]) windowBay(m, k * d * 0.27, 2.65, 0, 1.53, h * 0.45)
    })
}

function balcony(m: Mason, color: number) {
  m.block(0, 0, 0.76, 5.46, 0.25, 1.62, WALNUT)
  m.block(0, 0.25, 1.51, 5.39, 0.83, 0.12, 'oak')
  m.block(0, 1.08, 1.51, 5.5, 0.14, 0.23, WALNUT)
  for (const x of [-2.55, -0.85, 0.85, 2.55]) {
    m.block(x, 1.21, 1.51, 0.13, 1.84, 0.14, WALNUT)
    m.at(x, 0, 0, Math.PI / 2, () => m.beam(0, -1.61, -1.39, 0, 0, 0.23, 0.24, WALNUT))
  }
  m.block(0, 3.05, 0.78, 5.73, 0.19, 1.93, WALNUT)
  for (const s of [-1, 1]) {
    m.block(s * 2.62, 0.25, 0.73, 0.13, 0.97, 1.49, WALNUT)
    m.block(s * 1.61, 0.43, 1.59, 1.47, 0.46, 0.04, 'relief')
  }
  m.block(0, -0.68, 1.67, 1.48, 1.93, 0.075, ['stripe', color])
  for (const y of [-0.58, 1.02]) m.block(0, y, 1.73, 1.49, 0.18, 0.045, 'girih')
}

function townhouse(m: Mason, plot: (typeof homes)[number], i: number) {
  const { width: w, depth: d, roof: h, upper } = plot
  const finish = stone[i % stone.length]
  m.block(0, -0.6, 0, w, h + 0.6, d, finish)
  if (upper) {
    m.block(-w * 0.19, h, -d * 0.19, 6.1, 3.4, 4.8, finish)
    if (!m.far) {
      m.block(-w * 0.19, h + 3.07, -d * 0.19, 6.32, 0.33, 5.07, ASH)
      m.block(-w * 0.19, h + 0.53, -d * 0.19 + 2.45, 1.21, 1.85, 0.11, WALNUT)
    }
  }
  if (m.far) return
  m.block(0, h - 0.3, 0, w + 0.33, 0.34, d + 0.33, ASH)
  m.block(0, h + 0.04, 0, w - 0.36, 0.045, d - 0.36, tar)
  for (const s of [-1, 1]) {
    m.block(0, h, (s * (d - 0.12)) / 2, w, 0.51, 0.31, finish)
    m.block((s * (w - 0.12)) / 2, h, 0, 0.31, 0.51, d - 0.31, finish)
  }
  m.at(0, 0, d / 2 + 0.023, 0, () => {
    m.at(-w * 0.21, 0.14, 0, 0, () => {
      panel(m, 1.92, 3.22, 0.06, WALNUT, m.near ? 0.22 : 0)
      if (m.near) {
        m.block(0, 0, 0.11, 0.083, 2.96, 0.05, IRON)
        m.block(0, 0, 0.29, 2.31, 0.18, 0.67, ASH)
        m.block(0, 3.66, 0.16, 2.28, 0.32, 0.51, 'relief')
      }
    })
    for (const k of [0.12, 0.33]) windowBay(m, k * w, 1.73, 0, 0.9, 1.87)
    if (h > 7) {
      for (let j = -1; j <= 1; j++) windowBay(m, j * w * 0.25, h - 3.8, 0, 1.07, 2.28)
      if (m.near && plot.balcony) m.at(0, h - 4.15, 0, 0, () => balcony(m, cloth[i % 4]))
    }
    if (m.near) {
      for (let j = -4; j <= 4; j++) m.block((j * w) / 10, h - 0.62, 0, 0.19, 0.23, 0.97, WALNUT)
    }
  })
  if (m.near) {
    if (i % 5 === 2) {
      jar(m, -w * 0.28, h + 0.085, d * 0.23, 0.41)
      jar(m, -w * 0.28 + 0.88, h + 0.085, d * 0.23, 0.34, 0x86674d)
    }
    m.at(0, 0, -d / 2, Math.PI, () => {
      for (let j = -1; j <= 1; j++) windowBay(m, j * w * 0.3, h - 3.82, 0, 0.78, 1.81)
    })
    for (const s of [-1, 1])
      m.at((s * w) / 2, 0, 0, (s * Math.PI) / 2, () => {
        for (const j of [-1, 1]) windowBay(m, j * d * 0.24, h - 3.82, 0, 0.88, 2.32)
      })
    if (i % 3 !== 0) {
      m.block(w * 0.32, h, -d * 0.31, 1.12, 1.53, 1.12, finish, 0.06)
      m.block(w * 0.32, h + 1.53, -d * 0.31, 1.27, 0.23, 1.27, PALE)
      m.block(w * 0.32, h + 1.76, -d * 0.31, 0.63, 0.03, 0.63, DARK)
    }
    if (i % 4 === 3) {
      m.block(0, h + 0.085, d * 0.21, w * 0.63, 0.075, d * 0.37, ['stripe', cloth[Math.floor(i / 4) % 4]])
      for (const k of [-1, 1]) m.block(k * w * 0.27, h + 0.16, d * 0.21, 0.29, 0.04, d * 0.37, 'girih')
    }
  }
}

export function city(m: Mason, teeth: Mason, gate: Mason) {
  for (let i = 0; i < townEdge.length; i++) {
    const [x, z] = townEdge[i],
      [u, v] = townEdge[(i + 1) % townEdge.length]
    m.face(
      [x, 0.14, z],
      [u, 0.14, v],
      [0, 0.14, 0],
      [0, 0.14, 0],
      ['plaster', 0xb8a184],
      [0.5 + x / 192, 0.5 - z / 192, 0.5 + u / 192, 0.5 - v / 192, 0.5, 0.5, 0.5, 0.5],
    )
  }
  if (!m.far) {
    for (const x of gates) {
      m.block(x, 0.14, 23, 10.4, 0.04, 70, ASH)
      for (const s of [-1, 1]) m.block(x + s * 5.44, 0.14, 23, 0.48, 0.07, 70, warm)
    }
    m.drum(1, 0.14, -6, 12, 0.07, ASH, 12)
    for (const [i, stall] of stalls.entries()) m.at(stall.x, 0.14, stall.z, stall.yaw, () => marketRow(m, i))
  }
  for (const [x, z, h] of minarets) m.at(x, 0, z, 0, () => minaret(m, h))
  for (const [x, z, h, w, d, r] of halls) m.at(x, 0, z, 0, () => hall(m, w, d, h, r))
  homes.forEach((p, i) => m.at(p.x, 0, p.z, p.yaw, () => townhouse(m, p, i)))
  defenses(m, teeth)
  gateway(m, teeth, gate)
}
