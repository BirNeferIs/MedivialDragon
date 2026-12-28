import { ASH, DARK, IRON, PALE, TAU, WALNUT, type Finish, type Mason, type Point } from './geometry'
import { door, ring } from './details'
import { spur } from './survey'

const greyStone: Finish = ['ashlar', 0xe2dfd8]
const belt: Finish = ['ashlar', 0xc2b6a4]
const rubble: Finish = ['ashlar', 0xb1a492]

// The projecting wall and cylinder share their bedding planes. Cast each
// course over the exact footprint instead of stacking overlapping boxes.
function beak(m: Mason, bottom: number, top: number, spread: number, finish: Finish, cap: boolean) {
  function p(i: number, y: number): Point {
    const [x, z] = spur[i]
    return [x + (x > 10 ? spread : 0), y, z + (i < 2 ? spread : -spread)]
  }
  for (let i = 0; i < 3; i++) {
    const width = i === 1 ? 3.5 : 15.3
    m.face(
      p(i, bottom),
      p(i + 1, bottom),
      p(i + 1, top),
      p(i, top),
      finish,
      [0, (bottom + 4) / 40, width / 40, (top + 4) / 40],
      bottom < 0 ? 0.44 : 0.75,
    )
    if (spread > 0) {
      const [x, z] = spur[i],
        [u, v] = spur[i + 1]
      m.face([x, bottom, z], [u, bottom, v], p(i + 1, bottom), p(i, bottom), ASH, undefined, 0.48, 0.55)
    }
  }
  if (cap) {
    const y = top === 28 ? top - 0.004 : top
    m.face(p(0, y), p(1, y), p(2, y), p(3, y), finish)
  }
}

function shaft(m: Mason) {
  const n = m.near ? 48 : 32
  // A narrow entry on the west and seven south-facing light wells. The
  // reveal widens inwards through the thick stone to admit more daylight.
  const holes = [
    [-Math.PI / 2, 2, 4.05],
    ...Array.from({ length: 7 }, (_, i) => [0, 4.6 + 3.36 * i, 6.38 + 3.36 * i]),
  ]
  const rows = [-4, 0.32, 11.9, 27.42, 28]
  for (const [, a, b] of holes) rows.push(a, b)
  const pitch = 15.52 / 18
  for (let i = 0; i < 18; i++) {
    const y = 11.9 + i * pitch
    rows.push(y, y + pitch * 0.52)
  }
  rows.sort((a, b) => a - b)
  const p = (a: number, r: number, y: number): Point => [Math.sin(a) * r, y, Math.cos(a) * r]
  for (let j = 1; j < rows.length; j++) {
    const y = rows[j - 1],
      top = rows[j]
    if (top - y < 0.001) continue
    const rib = y >= 11.9 && y < 27.42 && ((y + top) / 2 - 11.9) % pitch < pitch * 0.52
    const r = y < 11.9 ? 8.25 : rib || y >= 27.42 || !m.near ? 8.05 : 7.82
    const finish = y >= 11.9 && !rib && y < 27.42 ? belt : greyStone
    const aperture = holes.find(([, a, b]) => y >= a && top <= b)
    for (let i = 0; i < n; i++) {
      const a = (TAU * (i - 0.5)) / n,
        b = (TAU * (i + 0.5)) / n
      const u = ((i % (n / 2)) * TAU * 8) / n / 40
      if (aperture && i === (aperture[0] === 0 ? 0 : (n * 3) / 4)) {
        const l = aperture[0] - 0.33,
          h = aperture[0] + 0.33
        if (m.near) {
          for (const [e, f] of [
            [a, l],
            [b, h],
          ]) {
            m.face(p(e, r, y), p(f, 3.3, y), p(f, 3.3, top), p(e, r, top), ASH, undefined, 0.56, 0.43)
          }
          for (const t of [aperture[1], aperture[2]]) {
            if (t === y || t === top)
              m.face(p(a, r, t), p(b, r, t), p(h, 3.3, t), p(l, 3.3, t), ASH, undefined, 0.58, 0.23)
          }
        } else {
          m.face(p(a, r, y), p(b, r, y), p(b, r, top), p(a, r, top), DARK)
        }
        continue
      }
      m.face(
        p(a, r, y),
        p(b, r, y),
        p(b, r, top),
        p(a, r, top),
        finish,
        [u, (y + 4) / 40, u + (TAU * 8) / n / 40, (top + 4) / 40],
        y < 0 ? 0.44 : rib ? 0.88 : 0.72,
      )
      if (!m.near && top === 11.9)
        m.face(p(a, r, top), p(b, r, top), p(b, 8.05, top), p(a, 8.05, top), greyStone)
      if (m.near && (rib || y >= 27.42 || top === 11.9)) {
        if (top < 28) m.face(p(a, r, top), p(b, r, top), p(b, 7.82, top), p(a, 7.82, top), greyStone)
        if (y >= 11.9) m.face(p(a, 7.82, y), p(b, 7.82, y), p(b, r, y), p(a, r, y), ASH, undefined, 0.54, 0.55)
      }
    }
    beak(m, y, top, rib && m.near ? 0.12 : 0, finish, top === 28 || (rib && m.near))
  }
  if (m.near) {
    for (let i = 0; i < 8; i++) {
      const y = i === 0 ? 0.32 : 0.79 + i * 3.36
      const ceiling = y + (i === 0 ? 3.83 : 3.36)
      // Enclose the chamber save for the splayed reveal. A shallow annular
      // vault leaves a small oculus through which the lower tier is lit.
      const angle = i === 0 ? -Math.PI / 2 : 0
      for (let j = 0; j < 20; j++) {
        const a = angle + 0.33 + (j * (TAU - 0.66)) / 20,
          b = angle + 0.33 + ((j + 1) * (TAU - 0.66)) / 20
        m.face(
          p(b, 3.3, y),
          p(a, 3.3, y),
          p(a, 3.3, ceiling),
          p(b, 3.3, ceiling),
          rubble,
          undefined,
          0.36,
          0.21,
        )
      }
      m.lathe(
        0,
        ceiling - 0.76,
        0,
        [
          [3.32, 0],
          [2.95, 0.37],
          [2.19, 0.61],
          [0.72, 0.75],
          [0.72, 0.76],
        ],
        rubble,
        20,
        false,
      )
    }
  }
}

export function maiden(m: Mason, teeth: Mason) {
  m.drum(0, -4, 0, 10.1, 4.32, rubble, m.far ? 16 : 40)
  if (m.far) {
    m.drum(0, 0, 0, 8.25, 28, greyStone, 16, 8.05)
    beak(m, -4, 28, 0, greyStone, true)
    return
  }
  shaft(m)
  const sides = m.near ? 48 : 32
  m.lathe(
    0,
    27.78,
    0,
    [
      [7.91, 0],
      [8.05, 0.22],
    ],
    ASH,
    sides,
    true,
    -Math.PI / sides,
  )
  // Blocks of the coping can be knocked loose independently of the deck.
  teeth.around(0, 28, 0, 7.6, 40, i => {
    if (i >= 6 && i <= 13) return
    teeth.block(0, 0, 0, 1.19, 0.35, 0.81, i % 4 === 0 ? ASH : greyStone, 0.055)
  })
  m.at(-8.25, 2, 0, -Math.PI / 2, () => {
    door(m, 1.12, 2.08, -0.31, false)
    ring(m, 1.14, 2.08, 0, 0.25, greyStone, 0.57, true, true)
    m.block(0, -2.6, 1.04, 3, 2.6, 2.4, ASH)
    for (let i = 0; i < 8; i++) m.block(0, -2.4, 2.42 + i * 0.35, 2.07, 2.19 - 0.22 * i, 0.36, greyStone)
  })
  m.at(-3.4, 28, -2.61, -0.23, () => {
    m.block(0, 0, 0, 2.16, 0.09, 1.36, WALNUT)
    for (const x of [-0.81, 0.81]) m.block(x, 0.09, 0, 0.11, 0.07, 1.42, IRON)
  })
  if (!m.near) return
  // A small relief tablet set off-axis from the door, fourteen metres up.
  m.at(-7.12, 13.57, 3.81, -1.079, () => {
    m.block(0, 0, -0.12, 1.68, 0.89, 0.33, PALE)
    m.block(0, 0.15, 0.06, 1.45, 0.58, 0.04, 'relief')
  })
  // Split limestone skirting on the seaward ledge.
  m.around(0, -0.44, 0, 9.6, 34, i => {
    if (i >= 23 && i <= 28) return
    const lift = 0.77 + 0.23 * Math.cos(i * 3.78)
    m.block(
      0,
      0,
      0.37 * Math.sin(i * 3.72),
      1.96,
      lift,
      1.64 + 0.51 * Math.cos(i * 4.18),
      i % 2 ? rubble : ASH,
      0.23,
    )
  })
}
