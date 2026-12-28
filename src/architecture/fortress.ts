import { ASH, DARK, GOLD, IRON, PALE, TAU, WALNUT, type Mason, type Point } from './geometry'
import { door, merlons, panel, passage, ring as moulding, windowBay } from './details'
import { roundCourt, squareCourt } from './survey'
import { well } from './village'

function battlement(m: Mason, x: number, h: number, z: number, radius: number, count: number, size: number) {
  m.around(x, h, z, radius, count, () => {
    const width = ((radius * TAU) / count) * 0.58
    m.block(0, 0, 0, width, size, size * 0.65)
    if (m.near) m.block(0, size, 0, width + 0.14, 0.19, size * 0.65 + 0.14, PALE, 0.068)
  })
}

// Slightly battered shaft, ribbed corbel cornice and a free central landing pad.
function tower(m: Mason, teeth: Mason, x: number, z: number, r: number, roof: number, coastal = false) {
  const n = m.far ? 10 : m.near ? 32 : 20
  const base = coastal ? r * 0.8 : r * 0.94
  const top = r * 0.8
  const limit = roof - 3.4
  const foot = coastal ? -5 : -16
  m.drum(x, foot, z, base, limit - foot, 'ashlar', n, top)
  m.drum(x, limit, z, r, m.far ? 3.4 : 2.92, 'ashlar', n)
  // The beacon remains visible beyond the detailed tower's draw distance.
  if (coastal) {
    m.drum(x + 5, roof, z - 3, 0.34, 2.8, IRON, 8)
    m.drum(x + 5, roof + 2.7, z - 3, 0.35, 0.86, IRON, 8, 0.96)
    m.drum(x + 5, roof + 3.53, z - 3, 0.86, 0.17, 0xff8e2c, 8, 0.6)
  }
  if (m.far) return

  m.drum(x, limit - 0.52, z, top * 1.04, 0.55, ASH, n)
  m.drum(x, limit + 0.18, z, r + 0.12, 0.48, 'relief', n)
  m.drum(x, roof - 0.52, z, r + 0.21, 0.52, PALE, n)
  // Top walking surface remains at the socket altitude. Only a narrow
  // parapet surrounds it, leaving the centre clear for a perched dragon.
  m.around(x, roof, z, r - 0.45, n, () => {
    m.block(0, 0, 0, (r * TAU) / n, 0.73, 1)
  })
  battlement(teeth, x, roof + 0.73, z, r - 0.5, coastal ? 14 : 16, coastal ? 1.45 : 2)
  m.around(x, limit - 3, z, (r + top) * 0.5 - 0.16, m.near ? 24 : 12, () => {
    m.block(0, 0, 0, r * 0.095, 3, r * 0.13, ASH, -0.22)
  })
  for (let y = roof - 13; y >= 6; y -= 12) {
    const radius = top + ((base - top) * (limit - y)) / (limit - foot)
    m.around(
      x,
      y,
      z,
      radius + 0.08,
      10,
      () => {
        windowBay(m, 0, 0, 0, 0.83, 3.3)
      },
      TAU / 20,
    )
  }
  if (coastal) {
    m.at(x, 7.2, z + base + 0.028, 0, () => {
      door(m, 2.6, 3.9, 0, false)
      moulding(m, 2.6, 3.9, 0.03, 0.35, PALE)
    })
    const stairs = m.near ? 36 : 14
    for (let i = 0; i < stairs; i++) {
      const a = 2.6 * (i / stairs - 1) + 0.035
      const h = (7.2 * (i + 1)) / stairs
      m.at(x + Math.sin(a) * 7.96, 0, z + Math.cos(a) * 7.96, a, () => {
        m.block(0, -1.2, 0, 24.3 / stairs, h + 1.2, 1.94, 'ashlar')
      })
    }
  }
}

function courtyard(m: Mason, teeth: Mason, round: boolean) {
  const plan = round ? roundCourt : squareCourt
  for (const { x, z, length, yaw } of plan) {
    m.at(x, 0, z, yaw, () => {
      m.block(0, -4, 0, length + 1, 8.6, 1.74)
      if (m.far) return
      m.block(0, 4.19, 0, length + 0.71, 0.41, 1.96, PALE)
      const loops = Math.ceil(length / 7)
      for (let i = 1; i < loops; i++) windowBay(m, (i / loops - 0.5) * length, 1.48, 0.87, 0.41, 1.84)
    })
    if (!m.far)
      teeth.at(x, 4.6, z, yaw, () => merlons(teeth, length - 0.52, 1.06, 0.94, Math.round(length / 2.1)))
  }
  m.at(0, 0, 16, 0, () => {
    passage(m, 3.14, 4.5, 6.3, 2.64)
    door(m, 3.14, 4.5, 0, false)
    for (const s of [-1, 1]) m.block(s * 2.58, -2, 0, 2.02, 8.3, 2.64)
    if (!m.far) {
      m.block(0, 5.92, 0, 7.44, 0.38, 3, PALE)
      m.block(0, 5.07, 1.32, 2.26, 0.54, 0.4, 'relief')
      m.block(0, -1, 0.06, 3.21, 1.12, 3.57, ASH)
    }
  })
  if (m.far) return
  well(m, 12, 0, 7)
  m.block(0, -0.98, 11.21, 4.27, 1.04, 6.78, ASH)
  // Grain storage pits in the bedrock, with fitted wooden covers.
  for (const side of [-1, 1])
    for (let i = -1; i <= 1; i++) {
      const x = side * 12.4,
        z = i * 3 - 1.8
      m.drum(x, -0.51, z, 1.06, 0.81, ASH, 12, 0.97)
      m.drum(x, 0.3, z, 0.74, 0.028, DARK, 12)
      if (m.near && !(side === 1 && i === 1)) {
        m.drum(x, 0.328, z, 0.78, 0.075, WALNUT, 12)
        for (const s of [-1, 1]) m.block(x + s * 0.33, 0.4, z, 0.076, 0.07, 1.4, IRON)
      }
    }
  if (m.near) {
    for (const x of [-4.73, -2.17, 0.43, 3.03, 5.63]) {
      m.drum(x, -0.64, -11.9, 0.94, 1.03, ASH, 12, 0.85)
      m.drum(x, 0.39, -11.9, 0.62, 0.018, DARK, 12)
    }
  }
}

export function roundTower(m: Mason, teeth: Mason, nardaran = false, roof = 25) {
  courtyard(m, teeth, true)
  tower(m, teeth, 0, 0, 9, roof, true)
  if (m.far) return
  m.drum(0, -3, 0, 7.87, 4.15, ASH, 24, 7.26)
  // Different storey spacing and a second ring of machicolations at Nardaran.
  for (const h of nardaran ? [11.83, 16.88] : [7.04, 14.6]) {
    m.drum(0, h, 0, 7.36, 0.29, ASH, 32)
    if (m.near) m.around(0, h + 0.34, 0, 7.19, 12, () => m.block(0, 0, 0, 0.21, 0.31, 0.13, DARK))
  }
  if (nardaran) {
    m.around(0, 16.98, 0, 7.26, 16, () => {
      m.block(0, 0, 0, 0.31, 1.96, 0.53, ASH, -0.33)
      m.block(0, 1.91, 0, 1.09, 0.43, 1.42, PALE)
    })
    m.drum(0, 19.19, 0, 7.77, 0.46, 'ashlar', 32)
    m.at(0, 11.65, 7.29, 0, () => m.block(0, 0, 0, 2.01, 0.78, 0.26, 'relief'))
  }
}

export function squareTower(m: Mason, teeth: Mason, ramana = false) {
  courtyard(m, teeth, false)
  // Engaged cylindrical buttresses at the four corners distinguish these
  // keeps from western square towers. The landing deck stays unobstructed.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = sx * 7.52,
        z = sz * 7.52
      const r = ramana ? 1.71 : 1.49
      m.drum(x, -2.71, z, r, 22.99, 'ashlar', m.far ? 8 : 16, r - 0.18)
      if (!m.far) {
        m.drum(x, 19.61, z, r - 0.18, 0.66, ASH, 16, r + 0.15)
        m.drum(x, 20.26, z, r + 0.15, 1.74, 'ashlar', 16)
        if (ramana) {
          m.drum(x, 22, z, r + 0.15, 0.69, PALE, 16)
          teeth.drum(x, 22.69, z, r - 0.18, 1.28, 'ashlar', 12)
        }
      }
    }
  if (m.far) {
    m.block(0, -5, 0, 17, 26, 17)
    m.block(0, 20, 0, 18, 2, 18)
    return
  }
  m.block(0, -5, 0, 18, 5.15, 18, ASH, 0.5)
  m.around(0, 0, 0, 7.4, 4, i => {
    if (i === 0) {
      passage(m, 3.6, 5.7, 20, 2)
      for (const s of [-1, 1]) m.block(s * 5.1, 0, 0, 6.6, 20, 2)
    } else {
      m.block(0, 0, 0, 16.8, 20, 2)
    }
    for (const y of [6.3, 13]) {
      for (const x of [-4.6, 0, 4.6]) windowBay(m, x, y, 1, 0.75, 3.1)
    }
    for (let j = -3; j <= 3; j++) m.block(j * 2.25, 17.86, 1.05, 0.75, 2.14, 0.58, ASH, -0.25)
    m.block(0, 19.72, 1.03, 17.44, 0.48, 0.64, 'relief')
    m.block(0, 22, 1.02, 17.94, 0.64, 1.05)
  })
  if (m.near) {
    const floors = ramana ? [5.86, 11.63, 17.34] : [5.86, 9.9, 13.91, 17.94]
    for (const y of floors) {
      for (let i = -4; i <= 4; i++) m.block(i * 0.95, y - 0.46, 0, 0.25, 0.31, 9.02, WALNUT)
      m.block(0, y - 0.15, 0, 8.52, 0.15, 8.51, 'oak')
      for (const x of [-4.16, 4.16]) m.block(x, y - 0.78, 0, 0.39, 0.33, 12.83, 'oak')
    }
    // Eight flights follow the perimeter. The final one emerges in the hatch.
    for (let k = 0; k < 8; k++) {
      m.at(0, k * 2.75, 0, ((k + 3) * Math.PI) / 2, () => {
        m.block(-5.26, -0.12, 5.25, 2.3, 0.29, 2.3, 'oak')
        for (let i = 0; i < 11; i++) m.block(-3.77 + 0.752 * i, i * 0.25, 5.25, 0.78, 0.27, 2.16, 'ashlar')
      })
    }
  }
  m.block(0, 20, 2.46, 18, 2, 13.08)
  m.block(0, 20, -7.72, 18, 2, 2.56)
  for (const s of [-1, 1]) m.block(7.06 * s, 20, -5.26, 3.88, 2, 2.36)
  teeth.around(0, 22.64, 0, 8.44, 4, () => merlons(teeth, 16.86, 1.55, 1.04, 6))
}

function curtain(m: Mason, teeth: Mason, x: number, z: number, yaw: number, width: number, height: number) {
  m.at(x, 0, z, yaw, () => {
    m.block(0, -17, 0, width, height + 17, 7)
    if (m.far) return
    m.block(0, 1.8, 0, width, 1, 7.6, ASH, 0.3)
    m.block(0, height - 3.15, 0, width, 1, 7.54, 'relief')
    m.block(0, height - 0.68, 0, width, 0.68, 8, PALE)
    m.block(0, height, 3.15, width, 1, 1.46)
    m.block(0, height, -3.14, width, 0.78, 1.13)
    const count = Math.round(width / 11.5)
    for (let i = 1; i < count; i++) {
      const px = width * (i / count - 0.5)
      windowBay(m, px, height - 10.7, 3.51, 0.82, 3.75)
      if (i % 2 === 0) {
        m.block(px, -16.2, 4.2, 5.4, height + 3.2, 5.3, ASH, 1.65)
        m.block(px, height - 13.05, 4.2, 2.4, 0.68, 2.4, PALE, 0.27)
      }
    }
  })
  if (!teeth.far) {
    teeth.at(x + Math.sin(yaw) * 3.15, height + 1, z + Math.cos(yaw) * 3.15, yaw, () => {
      merlons(teeth, width, 2.46, 1.5, Math.floor(width / 4))
    })
  }
}

function cupola(m: Mason, x: number, y: number, z: number, r: number, tiled: boolean, faceted = false) {
  const n = faceted ? 12 : m.far ? 10 : m.near ? 32 : 16
  const h = r * 0.7
  const radius = r * 0.95
  m.drum(x, y, z, radius, h, 'ashlar', n)
  if (!m.far) {
    m.drum(x, y, z, r, r * 0.089, ASH, n, r * 0.96)
    m.drum(x, y + h - 1.23, z, r * 0.97, 1, 'girih', n)
    m.drum(x, y + h - 0.26, z, r * 1.006, 0.45, PALE, n)
    m.around(x, y + h * 0.19, z, radius + 0.038, 12, () => windowBay(m, 0, 0, 0, r * 0.129, r * 0.335))
  }
  const profile: [number, number][] = []
  const steps = m.near ? 12 : m.far ? 4 : 7
  for (let i = 0; i <= steps; i++) {
    const a = (i * Math.PI) / (2 * steps)
    profile.push([i === steps ? 0 : r * Math.cos(a), r * (0.81 * Math.sin(a) + 0.09 * (1 - Math.cos(a)))])
  }
  m.lathe(x, y + h, z, profile, tiled ? 'mosaic' : 'ashlar', n, false)
  if (!m.far) {
    m.drum(x, y + h, z, r + 0.14, r * 0.042, tiled ? GOLD : PALE, n)
    const pole = y + h + r * 0.9
    m.lathe(
      x,
      pole - 0.23,
      z,
      [
        [r * 0.093, 0],
        [r * 0.07, 0.76],
        [r * 0.028, 1.09],
        [r * 0.055, 1.52],
        [r * 0.03, 2],
        [0, 3.81],
      ],
      GOLD,
      8,
    )
    if (m.near) {
      // Thin raised seams articulate the radial stone courses.
      m.around(x, y + h, z, 0, faceted ? 12 : 16, () => {
        for (let j = 1; j <= steps; j++) {
          const [a, b] = profile[j - 1],
            [c, d] = profile[j]
          const w = 0.08 + r * 0.004
          m.face(
            [-w, b, a + 0.04],
            [w, b, a + 0.04],
            [w, d + 0.04, c + 0.04],
            [-w, d + 0.04, c + 0.04],
            tiled ? GOLD : PALE,
          )
        }
      })
    }
  }
}

// A carved, eight-point interlace with alternating facets catches light at
// oblique angles even when the portal is seen from above.
function medallion(m: Mason, r: number) {
  function point(i: number, radius: number, z: number): Point {
    const a = (i * TAU) / 16
    return [Math.sin(a) * radius, Math.cos(a) * radius, z]
  }
  for (let i = 0; i < 16; i++) {
    const a = point(i, r, 0.04),
      b = point(i + 1, r, 0.04)
    const c = point(i + 1, r * (i % 2 ? 0.86 : 0.49), 0.23),
      d = point(i, r * (i % 2 ? 0.49 : 0.86), 0.23)
    m.face(a, b, c, d, ASH)
    const centre: Point = [0, 0, 0.26]
    m.face(c, d, centre, centre, i % 2 ? 0x326866 : 0x36575a)
    m.beam(c[0], c[1], d[0], d[1], 0.32, r * 0.09, 0.13, GOLD)
  }
}

// Staggered rows of limestone facets follow the narrowing half-vault.
function muqarnas(m: Mason, w: number, h: number, z: number) {
  const half = (row: number) => w * (0.369 - 0.263 * (row / 6) ** 1.75)
  for (let row = 0; row < 6; row++) {
    const n = 10 - row
    const y = h * (0.571 + row * 0.058)
    const pitch = (2 * half(row)) / n,
      crown = (2 * half(row + 1)) / n
    for (let i = 0; i < n; i++) {
      const x = i - n / 2
      const lowL: Point = [x * pitch, y, z],
        lowR: Point = [(x + 1) * pitch, y, z]
      const hiL: Point = [x * crown, y + h * 0.058, z],
        hiR: Point = [(x + 1) * crown, y + h * 0.058, z]
      const crest: Point = [(x + 0.5) * crown, y + h * 0.047, z + pitch * 0.54]
      const tail: Point = [(x + 0.5) * pitch, y - h * 0.022, z + pitch * 0.19]
      m.face(lowL, tail, crest, hiL, ASH)
      m.face(tail, lowR, hiR, crest, PALE)
      m.face(hiL, crest, hiR, hiR, 'ashlar')
      m.face(lowL, lowR, tail, tail, ASH)
    }
  }
}

function ceremonialPortal(m: Mason, w: number, h: number, z: number, shadow: boolean) {
  const b = w * 0.142
  if (shadow) {
    panel(m, w, h, z, m.far ? DARK : ['ashlar', 0xb09c80])
    if (!m.far) {
      panel(m, w * 0.57, h * 0.585, z + 0.05, DARK)
      moulding(m, w * 0.57, h * 0.585, z + 0.09, w * 0.032, 'relief')
      door(m, w * 0.44, h * 0.55, z + 0.1, true)
      moulding(m, w * 0.44, h * 0.55, z + 0.14, b * 0.39, ASH)
      for (const s of [-1, 1]) {
        m.block(s * w * 0.387, 0, z + 0.21, w * 0.093, h * 0.54, b * 0.28, ASH)
        m.block(s * w * 0.387, h * 0.54, z + 0.21, w * 0.12, b * 0.35, b * 0.42, PALE)
      }
      if (m.near) muqarnas(m, w, h, z + 0.13)
    }
  }
  if (m.far) return
  moulding(m, w, h, z + 0.06, b, 'relief')
  moulding(m, w, h, z + b * 0.25, b * 0.28, GOLD)
  for (const s of [-1, 1]) {
    m.block(s * (w / 2 + b * 1.78), 0, z + 0.26, b * 0.72, h + 2.44 * b, b * 0.79, PALE)
    m.block(s * (w / 2 + b * 1.11), 0, z + 0.15, b * 0.36, h + b * 1.83, 0.54, 'girih')
    if (m.near) {
      m.at(s * w * 0.505, h - b * 0.095, z + b * 0.1, 0, () => medallion(m, b * 0.83))
    }
  }
  m.block(0, h + b * 1.47, z + 0.17, w + b * 3.6, 1, 0.84, 'girih')
  m.block(0, h + b * 2, z + 0.56, w + b * 4.48, b * 0.45, b * 0.68, 'relief')
}

// An octagonal council chamber with its own open colonnade. The footprint
// of the lower storey remains aligned with the raised court's roof survey.
function divankhana(m: Mason) {
  m.block(0, 0, 0, 25, 9.12, 28)
  m.drum(0, 9.12, 0, 12.95, 0.72, ASH, 8)
  m.drum(0, 9.84, 0, 7.72, 15.2, 'ashlar', 8)
  m.drum(0, 25.04, 0, 13.24, 1.96, 'ashlar', 8)
  if (m.far) return
  m.block(0, 8.54, 0, 25.54, 0.58, 28.64, PALE)
  m.block(0, 7.89, 0, 25.26, 0.64, 28.26, 'relief')
  m.at(0, 0, 14.04, 0, () => ceremonialPortal(m, 5.24, 6.33, 0, true))
  for (const s of [-1, 1]) windowBay(m, s * 8.86, 2.12, 14, 1.78, 4.62, true)
  m.around(
    0,
    9.84,
    0,
    12.02,
    8,
    () => {
      m.lathe(
        0,
        0,
        0,
        [
          [1.04, 0],
          [1.04, 0.37],
          [0.64, 0.89],
          [0.56, 6.91],
          [0.98, 7.67],
          [1.07, 8.16],
        ],
        PALE,
        8,
      )
      m.drum(0, 0.63, 0, 0.87, 0.29, 'relief', 8)
      m.drum(0, 6.92, 0, 0.75, 0.27, 'relief', 8)
    },
    Math.PI / 8,
  )
  m.around(0, 18, 0, 11.11, 8, () => {
    passage(m, 7.28, 5.83, 7.04, 1.64, 4.77)
    for (const s of [-1, 1]) m.block(s * 4.13, 0, 0, 0.99, 7.04, 1.64)
  })
  m.around(
    0,
    10,
    0,
    7.19,
    8,
    () => {
      panel(m, 3.34, 9.23, 0, WALNUT, 0.32)
      if (m.near) windowBay(m, 0, 10.29, 0, 1.21, 3.57)
    },
    Math.PI / 8,
  )
  m.drum(0, 25.52, 0, 13.35, 0.78, 'relief', 8)
  m.drum(0, 26.49, 0, 13.6, 0.51, PALE, 8)
}

function gallery(m: Mason) {
  m.block(0, 9.33, 0, 26, 1.07, 10.2)
  m.block(0, 10.3, 0, 26.72, 1, 10.8, 'girih')
  m.block(0, 0, -4.75, 26, 9.33, 0.7)
  for (const side of [-1, 1]) m.block(side * 12.15, 0, 0, 1.7, 9.33, 10.2)
  for (let i = -1; i <= 1; i++) {
    m.at(i * 8.12, 0, 4.44, 0, () => passage(m, 6.36, 8.13, 9.33, 1.32))
    m.at(i * 8.12, 0, -4.35, 0, () => panel(m, 4.04, 7.22, 0, WALNUT, 0.46, ASH))
    if (m.near) {
      m.block(i * 8.12, 0, 0.74, 5.71, 0.04, 5.32, ['stripe', i === 0 ? 0x812630 : 0x176867])
      m.block(i * 8.12, 0, -2.86, 5.58, 0.91, 1.91, ['stripe', 0x995537])
    }
  }
  for (const s of [-1, 1]) {
    m.block(s * 4.06, 0, 4.44, 1.76, 9.33, 1.32)
    m.drum(s * 4.06, 0, 5.02, 0.59, 4.01, PALE, 8)
    m.drum(s * 4.06, 3.51, 5.02, 0.61, 0.56, ASH, 8, 0.86)
  }
}

function keep(m: Mason, teeth: Mason) {
  // Raised inner court with a stair, two flanking shrines and the divankhana.
  m.block(0, -1, -15, 109, 38, 90)
  m.block(0, 37, -23, 44, 39, 38)
  cupola(m, 0, 76, -23, 18.5, true)
  m.block(-38.5, 37, -10, 25, 27, 28)
  m.at(38.5, 37, -10, 0, () => divankhana(m))
  cupola(m, -38.5, 64, -10, 11, false)
  cupola(m, 38.5, 64, -10, 11, false, true)
  const mx = -49,
    mz = -44
  m.drum(mx, 37, mz, 6, 48, 'ashlar', 8, 4.5)
  m.drum(mx, 85, mz, 4.68, 5.2, 'ashlar', 12, 6.55)
  m.drum(mx, 90, mz, 6.55, 1.2, PALE, 12)
  m.around(mx, 91.1, mz, 4.22, 8, () => m.drum(0, 0, 0, 0.54, 8.68, ASH, 6))
  cupola(m, mx, 99.7, mz, 5.6, false)
  if (m.far) return

  // An octagonal reflecting basin and a tiled processional walk.
  m.block(0, 37.02, 13.46, 12, 0.06, 34.82, 'mosaic')
  for (const s of [-1, 1]) m.block(s * 6, 37.07, 13.46, 0.26, 0.06, 34.82, GOLD)
  m.drum(0, 37, 13, 7.88, 0.8, PALE, 8)
  m.drum(0, 37.81, 13, 7.16, 0.04, 0x387574, 8)
  m.lathe(
    0,
    37.86,
    13,
    [
      [1.74, 0],
      [0.64, 0.74],
      [0.6, 2],
      [2.24, 2.43],
      [2.24, 2.81],
    ],
    PALE,
    12,
  )
  m.drum(0, 40.67, 13, 2.02, 0.055, 0x387574, 12)

  for (const y of [59, 78, 84]) m.drum(mx, y, mz, 5.63, 1.1, 'girih', 12)
  m.block(0, 35.58, -15, 110.84, 1.42, 92.2, PALE)
  m.block(0, 33.6, -15, 109.65, 1, 90.65, 'relief')
  m.at(0, 10.03, 30.15, 0, () => ceremonialPortal(m, 14.4, 19.5, 0, true))
  for (let i = 0; i < (m.near ? 25 : 10); i++) {
    const t = (i + 1) / (m.near ? 25 : 10)
    m.block(0, 5, 49.4 - t * 18.95, 23.3, t * 5.03, m.near ? 0.81 : 2, ASH)
  }
  m.at(0, 37, -3.94, 0, () => ceremonialPortal(m, 18, 28, 0, true))
  m.block(0, 73.6, -23, 44.68, 1, 38.68, 'girih')
  m.block(0, 74.9, -23, 45.84, 1.12, 39.84, 'relief')
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 4.8
    m.at(x, 59, -42.08, Math.PI, () => windowBay(m, 0, 0, 0, 2.29, 7.4))
  }
  for (const s of [-1, 1]) {
    const x = s * 38.5
    if (s < 0) {
      m.block(x, 61.6, -10, 25.82, 1, 28.82, 'girih')
      m.block(x, 63.16, -10, 26.21, 0.88, 29.21, PALE)
      m.at(x, 37, 4.07, 0, () => ceremonialPortal(m, 10.84, 16, 0, true))
    }
    for (const a of [-1, 1]) {
      if (s < 0) windowBay(m, x + a * 9.49, 46, 4, 1.75, 6)
      windowBay(m, s * 18, 52 + a * 6, -4, 2.34, 7.26, true)
    }
    m.at(22 * s, 0, -23, (s * Math.PI) / 2, () => {
      for (let i = -2; i <= 2; i++) windowBay(m, i * 7, 64.5, 0, 2.84, 6.48)
    })
    m.at(54.51 * s, 0, -15, (s * Math.PI) / 2, () => {
      for (let i = -3; i <= 3; i++) {
        windowBay(m, i * 11.64, 20, 0, 2.25, 7.57)
        m.block(i * 11.64, 5, 0.98, 6.22, 14.12, 4.55, ASH, 1.6)
      }
    })
    for (let i = 0; i < 4; i++) {
      const px = s * (19 + i * 8.92)
      windowBay(m, px, 16, 30.08, 3.77, 10.87)
      windowBay(m, px, 30, 30.08, 1.18, 2.57)
    }
    tower(m, teeth, s * 55, 29.2, 9.55, 58)
    m.at(s * 38.2, 37, 19.3, 0, () => gallery(m))
  }
  for (let i = -4; i <= 4; i++) {
    m.at(i * 10.45, 0, -60.04, Math.PI, () => {
      m.block(0, 5, 0.44, 6.4, 21, 5.46, ASH, 1.51)
      windowBay(m, 0, 27.7, 0, 2, 4.38)
    })
  }
}

export function palace(m: Mason, teeth: Mason, gate: Mason) {
  // The foundation stops short of the gate's throat. The ramp rises from
  // terrain level to the court, so a broken gate really opens the entrance.
  m.block(0, -17, -5, 166, 22, 117, ASH)
  curtain(m, teeth, 0, -60, Math.PI, 164, 35)
  for (const s of [-1, 1]) {
    curtain(m, teeth, s * 82, 0, (s * Math.PI) / 2, 120, 35)
    curtain(m, teeth, s * 50, 60, 0, 64, 35)
    tower(m, teeth, s * 82, 60, 11.9, 46)
    tower(m, teeth, s * 82, -60, 11.9, 53)
    tower(m, teeth, s * 82, 0, 10.3, 41)
    tower(m, teeth, s * 20, 67, 9.65, 43)
    m.block(s * 13.75, -16, 67, 12.5, 53, 18)
  }
  m.at(0, 0, 67, 0, () => passage(m, 15, 22, 37, 18))
  m.block(0, 36.18, 67, 37, 0.88, 18.94, 'relief')
  gate.at(0, -0.2, 71, 0, () => door(gate, 15.06, 22.28, 0, true))
  if (!m.far) {
    ceremonialPortal(m, 15, 22, 76.35, false)
    m.block(0, 33, 76.34, 31, 1.01, 1.36, 'girih')
    teeth.at(0, 37, 75.28, 0, () => merlons(teeth, 26, 2.42, 1.6, 7))
    for (const s of [-1, 1]) {
      for (const [x, y, z] of [
        [s * 13, 11, 77.2],
        [s * 14, 37, 18],
      ]) {
        m.block(x, y, z - 0.81, 0.66, 0.69, 2.5, IRON)
        m.drum(x, y + 0.49, z, 0.27, 2.44, IRON, 8)
        m.drum(x, y + 2.83, z, 0.53, 1.18, IRON, 8, 1.45)
        m.drum(x, y + 4.01, z, 1.29, 0.12, 0xff8e2c, 8)
        for (let j = 0; j < 8; j++) {
          m.drum(
            x + Math.sin((j * TAU) / 8) * 1.32,
            y + 3.85,
            z + Math.cos((j * TAU) / 8) * 1.32,
            0.096,
            1.04,
            IRON,
            5,
            0.04,
          )
        }
      }
      m.block(11.38 * s, -8, 56, 7.77, 13, 6)
      m.at(s * 63.75, 5, 0, (s * Math.PI) / 2, () => {
        for (let i = -2; i <= 2; i++) {
          m.block(i * 11, 0, 0, 10.97, 10, 13)
          m.at(i * 11, 0, 6.57, 0, () => panel(m, 7.48, 8.4, 0, DARK, 0.53))
        }
      })
    }
  }
  m.face([-7.5, 0, 62], [7.5, 0, 62], [7.5, 5.06, 53], [-7.5, 5.06, 53], ASH)
  keep(m, teeth)
}

export function bridge(m: Mason) {
  for (let i = -2; i <= 2; i++) {
    m.at(i * 64, 0, 0, 0, () => passage(m, 54, 43, 49.2, 13.4, 15, true))
  }
  for (let i = 0; i <= 5; i++) {
    const x = (i - 2.5) * 64
    const edge = i === 0 || i === 5
    m.block(edge ? x - Math.sign(x) * 2.5 : x, -12, 0, edge ? 5 : 10, 61.2, 13.4)
    if (!edge && !m.far) {
      m.block(x, -9, 0, 12, 35, 15.46, ASH, 1.25)
      m.block(x, 26, 0, 10.8, 1.45, 14.8, PALE, 0.38)
      for (const s of [-1, 1]) {
        m.at(x, 0, s * 6.72, s > 0 ? 0 : Math.PI, () => {
          windowBay(m, 0, 36.2, 0, 2.28, 6.36)
          m.block(0, 42.87, 0.17, 2.97, 1, 0.68, 'girih')
        })
      }
    }
  }
  m.block(0, 49.2, 0, 320, 0.8, 14, 'ashlar')
  for (const side of [-1, 1]) {
    m.block(0, 50, 6.31 * side, 320, 1.1, 1.22, 'ashlar')
    if (m.far) continue
    m.block(0, 51.1, 6.31 * side, 320, 0.24, 1.42, PALE)
    m.block(0, 47.9, 6.53 * side, 320, 1, 0.8, 'relief')
    for (let i = -9; i <= 9; i++) {
      const x = i * 16
      m.block(x, 50, 6.31 * side, 1.79, 1.84, 1.64)
      m.block(x, 51.84, 6.31 * side, 1.97, 0.49, 1.8, PALE, 0.24)
      if (i % 4 === 0) {
        m.drum(x, 52.28, 6.31 * side, 0.22, 1.64, IRON, 8)
        m.drum(x, 53.85, 6.31 * side, 0.33, 0.61, IRON, 8, 0.69)
      }
    }
  }
}
