import { panel, passage, ring, windowBay } from './details'
import { ASH, DARK, IRON, PALE, WALNUT, type Finish, type Mason, type Point } from './geometry'
import { altarPiers, cellCounts, run, templeCourt, templeEdge, type PlanPoint } from './survey'
import { jar, rug } from './village'

const honey: Finish = ['ashlar', 0xffebc8]
const soot: Finish = ['ashlar', 0x85634c]
const embers = 0xff6322
export const altarFires = [
  [0, 2.12, 0, 3.62] as const,
  ...altarPiers.flatMap(x => altarPiers.map(z => [x, 10.95, z, 1.65] as const)),
]

function altar(m: Mason) {
  for (let i = 0; i < 4; i++)
    m.block(0, 0.18 + i * 0.235, 0, 13 - i * 0.7, 0.235, 13 - i * 0.7, i === 3 ? PALE : 'ashlar')
  for (const x of altarPiers)
    for (const z of altarPiers) {
      m.block(x, 1.12, z, 2.1, 6.24, 2.1, honey)
      if (!m.far) {
        m.block(x, 1.12, z, 2.32, 0.44, 2.32, ASH, 0.08)
        m.block(x, 4.02, z, 2.31, 0.27, 2.31, PALE)
        m.block(x, 4.29, z, 2.24, 0.16, 2.24, 'relief')
      }
      // Four separate wind guards and a recessed coal bed beneath each flame.
      m.block(x, 8.43, z, 1.65, 1.95, 1.65, honey, 0.27)
      m.block(x, 10.38, z, 1.19, 0.47, 1.19, soot)
      m.block(x, 10.85, z, 0.81, 0.1, 0.81, embers)
      if (!m.far) {
        m.block(x, 10.29, z, 1.4, 0.21, 1.4, ASH)
        m.around(x, 10.8, z, 0.55, 4, () => m.block(0, 0, 0, 1.31, 0.18, 0.2, soot))
      }
    }
  m.around(0, 1.12, 0, 4.05, 4, () => {
    passage(m, 6, 5.42, 6.24, 2.1, 3.44)
    if (!m.far) {
      m.block(0, 5.59, 1.09, 1.89, 0.53, 0.25, 'relief')
      for (const side of [-1, 1]) {
        m.block(side * 4.63, 5.76, 1.28, 0.44, 0.36, 0.92, ASH)
        if (m.near) m.block(side * 4.63, 5.86, 1.76, 0.28, 0.18, 0.02, DARK)
      }
    }
  })
  m.block(0, 7.36, 0, 10.2, 1.07, 10.2, honey)
  // Even the distant tier needs a soffit over the open crossing.
  if (m.far) m.face([-3, 7.36, -3], [3, 7.36, -3], [3, 7.36, 3], [-3, 7.36, 3], ASH)
  if (!m.far) {
    m.block(0, 7.41, 0, 10.51, 0.21, 10.51, ASH)
    m.block(0, 7.96, 0, 10.62, 0.25, 10.62, PALE, 0.09)
    m.around(0, 8.21, 0, 4.89, 4, () => m.block(0, 0, 0, 10.21, 0.29, 0.4, honey))
  }
  // A low, faceted dome rises from the square crossing.
  const courses = m.near ? 9 : m.far ? 3 : 5
  const profile: [number, number][] = [[3.16, 0]]
  for (let i = 0; i <= courses; i++) {
    const a = (i * Math.PI) / (2 * courses)
    profile.push([i === courses ? 0 : 3.16 * Math.cos(a), 0.24 + 2.13 * Math.sin(a)])
  }
  m.lathe(0, 8.43, 0, profile, honey, m.far ? 8 : 16, false)
  m.block(0, 1.12, 0, 2.6, 0.47, 2.6, ASH, 0.15)
  m.block(0, 1.59, 0, 2.23, 0.38, 2.23, soot, -0.09)
  m.block(0, 1.97, 0, 2.01, 0.15, 2.01, embers)
  if (m.near) {
    m.around(0, 1.91, 0, 1.16, 4, () => {
      m.block(0, 0, 0, 2.52, 0.23, 0.22, soot)
      for (const x of [-0.85, 0, 0.85]) m.block(x, 0.17, 0, 0.075, 0.44, 0.075, IRON)
    })
    for (let i = -3; i <= 3; i++) m.block(0, 2.12, i * 0.28, 2.28, 0.052, 0.05, IRON)
  }
}

function gallery(m: Mason) {
  m.at(0, 0.18, 24, 0, () => {
    passage(m, 7, 6.12, 7.22, 9, 3.75)
    for (const s of [-1, 1]) m.block(s * 4.75, 0, 0, 2.5, 7.22, 9, honey)
    if (m.far) {
      m.block(0, 7.22, 0, 12, 4.1, 9)
      return
    }
    m.block(0, 6.82, 0, 12.36, 0.4, 9.36, PALE)
    m.block(0, 7.22, 0, 12, 0.91, 9, ASH)
    m.block(0, 10.86, 0, 12, 0.46, 9, honey)
    m.block(0, 10.67, 0, 12.36, 0.21, 9.35, PALE)
    for (const side of [-1, 1]) {
      m.at(0, 0, side * 4.11, side > 0 ? 0 : Math.PI, () => {
        m.block(0, 6.27, 0.5, 2.91, 0.49, 0.29, 'relief')
        for (const x of [-5.63, -1.88, 1.88, 5.63]) {
          m.block(x, 8.13, 0, 0.74, 2.54, 0.78)
          m.block(x, 10.32, 0, 0.85, 0.35, 0.89, PALE, -0.09)
        }
        if (m.near) {
          for (const x of [-3.75, 0, 3.75]) m.at(x, 8.13, 0, 0, () => passage(m, 3.01, 2.37, 2.54, 0.78, 1.28))
        }
      })
      m.block(side * 5.61, 8.13, 0, 0.78, 2.54, 7.45)
      if (m.near) {
        m.at(side * 6, 8.29, 0, (side * Math.PI) / 2, () => {
          for (const x of [-2.2, 0, 2.2]) windowBay(m, x, 0, 0, 0.68, 1.97)
        })
      }
    }
    if (m.near) {
      for (let i = -4; i <= 4; i++) m.block(i * 1.31, 10.44, 0, 0.26, 0.24, 9.75, WALNUT)
    }
  })
  const steps = m.near ? 31 : 12
  for (let i = 0; i < steps; i++) {
    m.block(4.84, 0.18, 8.5 + (11 * (i + 0.5)) / steps, 2.14, (7.22 * (i + 1)) / steps, 11 / steps, ASH)
  }
}

function courtFurniture(m: Mason) {
  // A low stone-lined ash pit and worn, staggered steps leave the axes
  // between the central arches and the four approaches unobstructed.
  m.at(-11.61, 0.18, 10.41, 0, () => {
    m.block(0, 0, 0, 5.91, 0.13, 5.17, soot)
    for (const s of [-1, 1]) {
      m.block(s * 2.87, 0, 0, 0.53, 0.65, 5.68, ASH)
      m.block(0, 0, s * 2.57, 5.25, 0.65, 0.55, honey)
      m.block(s * 2.77, 0.65, 0, 0.76, 0.17, 5.85, PALE)
      m.block(0, 0.65, s * 2.57, 4.78, 0.17, 0.72, PALE)
    }
    for (let j = 0; j < 3; j++) m.block(-2.21 + j * 0.46, 0.13, 0, 0.46, 0.49 - j * 0.16, 4.62, ASH)
    m.block(0, 0.13, 0, 1.78, 0.067, 1.79, 0x54362c)
  })
  for (const [x, z, yaw] of [
    [-12.42, -9.47, 0.54],
    [12.84, -8.25, -0.61],
    [12.39, 11.84, 0.19],
  ]) {
    m.at(x, 0.18, z, yaw, () => {
      m.block(0, 0, 0, 5.71, 0.34, 1.71, ASH)
      m.block(0, 0.34, 0, 5.54, 0.14, 1.64, honey)
      if (!m.near) return
      jar(m, 1.9, 0.48, 0, 0.49)
      jar(m, 1.03, 0.48, 0, 0.31, 0x7b9683)
      rug(m, -0.88, 0.48, 0, 2.71, 1.46, 0x894a36)
    })
  }
}

function cell(m: Mason, w: number, i: number) {
  const span = 1.33 + (i % 3) * 0.12
  const height = 2.25 + (i % 4) * 0.08
  const half = (w - span) * 0.5
  const finish = i % 3 ? honey : 'ashlar'
  if (m.near) {
    // Cut a proper opening. The jambs stop at the underside of the lintel.
    for (const s of [-1, 1]) m.block((s * (span + half)) / 2, 0, -0.32, half, 4.52, 0.64, finish)
    m.block(0, height, -0.32, span, 4.52 - height, 0.64, finish)
    m.block(0, 0, -1.14, span, 0.12, 2.66, ASH)
    if (i % 3) {
      m.block(0, 0, -0.63, span, height, 0.1, WALNUT)
      for (const y of [0.16, 1.38, 1.98]) m.block(0, y, -0.54, span, 0.085, 0.08, IRON)
    } else {
      m.block(0, 0, -4.34, w * 0.68, 0.45, 1.72, ASH)
      m.block(0, 0.45, -4.34, w * 0.63, 0.06, 1.55, ['stripe', 0x973c28])
      m.block(0, 4.11, -2.6, w, 0.34, 0.3, WALNUT)
    }
  } else {
    m.block(0, 0, -0.32, w, 4.52, 0.64, finish)
    panel(m, span, height, 0.017, i % 3 ? WALNUT : DARK)
  }
  m.block(0, height, 0.012, span + 0.64, 0.32, 0.24, ASH)
  if (m.near) {
    for (const s of [-1, 1]) m.block((s * (span + 0.16)) / 2, 0, 0.067, 0.18, height, 0.19, ASH)
    ring(m, span + 0.38, height + 1.13, 0.03, 0.19, PALE, 0.83, true, true)
    m.block(0, height + 0.38, 0.043, 1.15, 0.47, 0.11, 'relief')
    windowBay(m, w * 0.37, 2.74, 0, 0.35, 0.53)
  }
}

function galleryWing(m: Mason, i: number) {
  const next = (i + 1) % 5
  const a = templeCourt[i],
    b = templeCourt[next],
    c = templeEdge[next],
    d = templeEdge[i]
  const inside = run(a, b),
    outside = run(d, c)
  const p = ([x, z]: PlanPoint, y: number): Point => [x, y, z]
  const count = cellCounts[i]
  const width = (inside.length - (i === 0 ? 12 : 0)) / count
  // The two roof edges have different lengths. Cut the gate reveal out of
  // each slab and run a shared radial partition at every change of direction.
  function slab(a: PlanPoint, b: PlanPoint, c: PlanPoint, d: PlanPoint) {
    m.face(p(a, 5.2), p(b, 5.2), p(c, 5.2), p(d, 5.2), ASH)
    m.face(p(b, 4.7), p(a, 4.7), p(a, 5.2), p(b, 5.2), PALE)
    m.face(p(d, -2), p(c, -2), p(c, 5.2), p(d, 5.2), honey)
    if (!m.far) m.face(p(d, 4.7), p(c, 4.7), p(b, 4.7), p(a, 4.7), ASH, undefined, 0.53, 0.52)
    if (m.far) m.face(p(b, -2), p(a, -2), p(a, 4.7), p(b, 4.7), honey)
  }
  if (i === 0) {
    slab(a, [-6, 19.5], [-6, 28.5], d)
    slab([6, 19.5], b, c, [6, 28.5])
  } else slab(a, b, c, d)
  if (m.far) return
  m.at(outside.x, 0, outside.z, outside.yaw, () => {
    const w = i === 0 ? (outside.length - 12) / 2 : outside.length
    for (const x of i === 0 ? [-6 - w / 2, 6 + w / 2] : [0]) {
      m.block(x, 4.73, 0, w, 0.35, 0.46, ASH)
      m.block(x, 0, 0, w, 0.92, 0.54, ASH, 0.13)
    }
    for (let j = 0; j < count; j++) {
      const x = ((j + 0.5 - count / 2) * outside.length) / count
      if (i === 0 && Math.abs(x) < 7) continue
      windowBay(m, x, 2.61, 0, 0.53, 1.24)
    }
  })
  for (let k = 0; k < count; k++) {
    const u = (k + 0.5 - count / 2) * width + (i === 0 ? (k < 2 ? -6 : 6) : 0)
    const x = inside.x + inside.c * u,
      z = inside.z - inside.s * u
    m.at(x, 0.18, z, inside.yaw + Math.PI, () => cell(m, width, i * 7 + k))
    if (!m.near) continue
    const l = x - width * inside.c * 0.5,
      t = z + width * inside.s * 0.5
    const wall = run([l, t], [(l * 19) / 13, (t * 19) / 13])
    m.at(wall.x, 0.18, wall.z, wall.yaw, () => m.block(0, 0, 0, wall.length, 4.52, 0.42, ASH))
    if ((k + i) % 3 === 0) {
      m.at(x, 5.2, z, inside.yaw, () => {
        m.block(0, 0, 3.2, 1.13, 1.24, 1.15, honey, 0.15)
        m.block(0, 1.24, 3.2, 1, 0.19, 1, ASH)
        m.block(0, 1.43, 3.2, 0.56, 0.02, 0.56, DARK)
      })
    }
  }
}

export function temple(m: Mason) {
  for (let i = 0; i < 5; i++) {
    const [x, z] = templeEdge[i],
      [u, v] = templeEdge[(i + 1) % 5]
    m.face([x, -5, z], [u, -5, v], [u, 0.18, v], [x, 0.18, z], ASH)
    m.face(
      [x, 0.18, z],
      [u, 0.18, v],
      [0, 0.18, 0],
      [0, 0.18, 0],
      ['ashlar', 0xd7c6ad],
      [0.5 + x / 72, 0.5 - z / 72, 0.5 + u / 72, 0.5 - v / 72, 0.5, 0.5, 0.5, 0.5],
    )
    galleryWing(m, i)
  }
  if (!m.far) {
    courtFurniture(m)
    m.around(0, 0.18, 0, 6.5, 4, j => {
      const d = j === 0 ? 21.86 : 10.2
      m.block(0, 0, d / 2, 4.07, 0.035, d, 'ashlar')
      for (const s of [-1, 1]) m.block(s * 2.16, 0, d / 2, 0.23, 0.054, d, ASH)
    })
  }
  gallery(m)
  altar(m)
}
