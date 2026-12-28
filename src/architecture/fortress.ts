import { ASH, DARK, GOLD, IRON, PALE, TAU, type Mason } from './geometry'
import { door, merlons, panel, passage, ring as moulding, windowBay } from './details'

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
    m.drum(x + 5, roof, z - 3, 0.34, 2.8, IRON, 8)
    m.drum(x + 5, roof + 2.7, z - 3, 0.35, 0.86, IRON, 8, 0.96)
    m.drum(x + 5, roof + 3.53, z - 3, 0.86, 0.17, 0xff8e2c, 8, 0.6)
  }
}

export function roundTower(m: Mason, teeth: Mason) {
  tower(m, teeth, 0, 0, 9, 25, true)
}

export function squareTower(m: Mason, teeth: Mason) {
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

function cupola(m: Mason, x: number, y: number, z: number, r: number, tiled: boolean) {
  const n = m.far ? 10 : m.near ? 32 : 16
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
      m.around(x, y + h, z, 0, 16, () => {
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

function ceremonialPortal(m: Mason, w: number, h: number, z: number, shadow: boolean) {
  const b = w * 0.142
  if (shadow) {
    panel(m, w, h, z, 0x382c26)
    if (!m.far) {
      panel(m, w * 0.72, h * 0.85, z + 0.05, DARK)
      door(m, w * 0.44, h * 0.55, z + 0.1, true)
    }
  }
  if (m.far) return
  moulding(m, w, h, z + 0.06, b, 'relief')
  moulding(m, w, h, z + b * 0.25, b * 0.28, GOLD)
  for (const s of [-1, 1]) {
    m.block(s * (w / 2 + b * 1.78), 0, z + 0.26, b * 0.72, h + 2.44 * b, b * 0.79, PALE)
    m.block(s * (w / 2 + b * 1.11), 0, z + 0.15, b * 0.36, h + b * 1.83, 0.54, 'girih')
    if (m.near) {
      m.at(s * w * 0.505, h - b * 0.095, z + b * 0.1, 0, () => {
        for (let i = 0; i < 8; i++) {
          const a = (i * TAU) / 8
          m.beam(0, 0, Math.sin(a) * b * 0.72, Math.cos(a) * b * 0.72, 0.29, b * 0.32, 0.38, GOLD)
        }
      })
    }
  }
  m.block(0, h + b * 1.47, z + 0.17, w + b * 3.6, 1, 0.84, 'girih')
  m.block(0, h + b * 2, z + 0.56, w + b * 4.48, b * 0.45, b * 0.68, 'relief')
}

function keep(m: Mason, teeth: Mason) {
  // Raised inner court with a stair, two flanking shrines and the divankhana.
  m.block(0, -1, -15, 109, 38, 90)
  m.block(0, 37, -23, 44, 39, 38)
  cupola(m, 0, 76, -23, 18.5, true)
  for (const s of [-1, 1]) {
    m.block(s * 38.5, 37, -10, 25, 27, 28)
    cupola(m, s * 38.5, 64, -10, 11, false)
  }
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
    windowBay(m, x, 59, -42.08, 2.29, 7.4)
  }
  for (const s of [-1, 1]) {
    const x = s * 38.5
    m.block(x, 61.6, -10, 25.82, 1, 28.82, 'girih')
    m.block(x, 63.16, -10, 26.21, 0.88, 29.21, PALE)
    m.at(x, 37, 4.07, 0, () => ceremonialPortal(m, 10.84, 16, 0, true))
    for (const a of [-1, 1]) {
      windowBay(m, x + a * 9.49, 46, 4, 1.75, 6)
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
    m.block(s * 38.2, 37, 19.3, 26, 10.4, 10.2)
    m.block(s * 38.2, 47.3, 19.3, 26.72, 1, 10.8, 'girih')
    for (let i = -1; i <= 1; i++) {
      m.at(s * 38.2 + i * 8.12, 37, 24.48, 0, () => panel(m, 5.32, 8.36, 0, DARK, 0.61))
    }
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
