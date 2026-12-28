import { ASH, DARK, GOLD, IRON, PALE, TAU, WALNUT, type Mason, type Finish, type Point } from './geometry'

// A pointed spring line for portals. A round arch shares the same curve for
// actual soffit geometry, mouldings, shutters and spandrels.
function arch(i: number, n: number, w: number, h: number, rise: number, rounded: boolean) {
  const a = Math.PI * (i / n - 0.5)
  const x = Math.sin(a)
  const t = Math.abs(x)
  const lift = rounded ? Math.cos(a) : Math.sqrt((1 - t) * (1 + 0.25 * t))
  return [w * 0.5 * x, h - rise + rise * lift]
}

function archRise(w: number, h: number) {
  return Math.min(w * 0.73, h * 0.63)
}

// A real aperture: the space beneath the arch remains empty from front to back.
// Faces above the soffit are mapped in planar coordinates, not stretched to it.
export function passage(
  m: Mason,
  w: number,
  h: number,
  top: number,
  depth: number,
  rise = archRise(w, h),
  round = false,
) {
  const n = m.far ? 8 : m.near ? 32 : 16
  const z = depth / 2
  const u = Math.min(1, w / 40),
    v = Math.min(1, top / 40)
  const spring = h - rise
  for (let i = 0; i < n; i++) {
    const [x0, y0] = arch(i, n, w, h, rise, round)
    const [x1, y1] = arch(i + 1, n, w, h, rise, round)
    const a: Point = [x0, y0, z],
      b: Point = [x1, y1, z],
      c: Point = [x1, y1, -z],
      d: Point = [x0, y0, -z]
    const [u0, u1] = [(x0 / w + 0.5) * u, (x1 / w + 0.5) * u]
    const v0 = (y0 / top) * v,
      v1 = (y1 / top) * v
    m.face(a, b, [x1, top, z], [x0, top, z], 'ashlar', [u0, v0, u1, v1, u1, v, u0, v])
    m.face(c, d, [x0, top, -z], [x1, top, -z], 'ashlar', [u1, v1, u0, v0, u0, v, u1, v])
    m.face(d, c, b, a, ASH, [u0, 0, u1, depth / 40], 0.48, 0.54)
  }
  m.face([-w / 2, top, z], [w / 2, top, z], [w / 2, top, -z], [-w / 2, top, -z], 'ashlar')
  if (!m.far) {
    for (const dir of [-1, 1]) {
      m.at(0, 0, 0, dir === 1 ? 0 : Math.PI, () => {
        ring(m, w, h, z, Math.min(w * 0.1, 2.6), PALE, rise, round, true)
        if (m.near) ring(m, w * 1.02, h + 0.01 * w, z + w * 0.014, w * 0.022, ASH, rise + w * 0.01, round)
        for (const s of [-1, 1]) {
          m.block(s * (w / 2 + w * 0.045), spring - 0.26, z, w * 0.102, 0.52, 0.75, 'relief')
        }
      })
    }
  }
}

export function ring(
  m: Mason,
  w: number,
  h: number,
  z: number,
  width: number,
  finish: Finish,
  rise = archRise(w, h),
  round = false,
  voussoirs = false,
) {
  const n = voussoirs ? (m.near ? (w < 6 ? 14 : 32) : 16) : m.near ? 12 : 6
  const spring = h - rise
  const back = z - 0.015
  const front = z + width * 0.27
  for (let i = 0; i < n; i++) {
    const [x0, y0] = arch(i, n, w, h, rise, round)
    const [x1, y1] = arch(i + 1, n, w, h, rise, round)
    const [l, a] = arch(i, n, w + width * 2, h + width, rise + width, round)
    const [r, b] = arch(i + 1, n, w + width * 2, h + width, rise + width, round)
    const shade = voussoirs ? 0.77 + ((i * 7) % 9) * 0.034 : 0.98
    const uv: [number, number, number, number] | undefined =
      finish === 'relief' ? [i / n, 0, (i + 1) / n, 1] : undefined
    m.face([x0, y0, front], [x1, y1, front], [r, b, front], [l, a, front], finish, uv, shade * 0.8, shade)
    if (m.near) {
      m.face([x0, y0, back], [x1, y1, back], [x1, y1, front], [x0, y0, front], finish, undefined, 0.44, 0.66)
      m.face([l, a, front], [r, b, front], [r, b, back], [l, a, back], finish)
      if (voussoirs) {
        const dx = (a - y0) * 0.023,
          dy = (x0 - l) * 0.023
        m.face(
          [x0, y0, front + 0.019],
          [x0 + dx, y0 + dy, front + 0.019],
          [l + dx, a + dy, front + 0.019],
          [l, a, front + 0.019],
          0x88745c,
        )
      }
    }
  }
  for (const s of [-1, 1]) {
    m.block(s * (w + width) * 0.5, 0, (front + back) / 2, width, spring, front - back, finish)
  }
}

// A recessed arcade/window silhouette. Its pointed head is mapped separately
// from the rectangular body to keep the timber and grille vertical.
export function panel(
  m: Mason,
  w: number,
  h: number,
  z: number,
  finish: Finish,
  border = 0,
  edge: Finish = PALE,
) {
  const rise = archRise(w, h)
  const spring = h - rise
  const n = m.far ? 4 : m.near ? 12 : 6
  const w2 = w / 2
  m.face([-w2, 0, z], [w2, 0, z], [w2, spring, z], [-w2, spring, z], finish, [0, 0, 1, 0.62], 0.7, 0.62)
  for (let i = 0; i < n; i++) {
    const [x0, y0] = arch(i, n, w, h, rise, false)
    const [x1, y1] = arch(i + 1, n, w, h, rise, false)
    const l: Point = [x0, spring, z],
      r: Point = [x1, spring, z]
    const u0 = x0 / w + 0.5,
      u1 = x1 / w + 0.5
    const v0 = 0.62 + (0.38 * (y0 - spring)) / rise,
      v1 = 0.62 + (0.38 * (y1 - spring)) / rise
    m.face(l, r, [x1, y1, z], [x0, y0, z], finish, [u0, 0.62, u1, 0.62, u1, v1, u0, v0], 0.62, 0.25)
  }
  if (border && !m.far) ring(m, w, h, z, border, edge)
}

export function windowBay(m: Mason, x: number, y: number, z: number, w: number, h: number, grille = false) {
  m.at(x, y, z + 0.036, 0, () => {
    if (w < 1.26 && !grille) {
      // Small arrow loops are repeated hundreds of times on a single keep.
      // Their pale reveal and dark recess need only a few triangles.
      const slit = (r: number, height: number, dz: number, color: Finish) => {
        const spring = height - r * 1.27
        const tip: Point = [0, height, dz]
        m.face([-r, 0, dz], [r, 0, dz], [r, spring, dz], [-r, spring, dz], color)
        m.face([-r, spring, dz], [r, spring, dz], tip, tip, color)
      }
      if (m.near) slit(w * 0.7, h + w * 0.21, 0, PALE)
      slit(w * 0.5, h, 0.039, DARK)
      if (m.near) m.block(0, -0.07 * w, 0, w * 1.51, 0.12 * w, w * 0.38, PALE)
      return
    }
    panel(m, w, h, 0, DARK, m.near ? w * 0.19 : 0)
    if (m.near) {
      m.block(0, -0.13 * w, 0, w * 1.56, 0.16 * w, w * 0.43, PALE)
      if (grille) {
        for (const s of [-1, 0, 1]) m.block(s * w * 0.28, 0, 0.04, w * 0.044, h * 0.76, 0.064, WALNUT)
        m.block(0, 0.4 * h, 0.04, w, w * 0.052, 0.074, WALNUT)
      }
    }
  })
}

export function door(m: Mason, w: number, h: number, z: number, grand: boolean) {
  panel(m, w, h, z, 'oak')
  if (m.far) return
  const line = w * 0.024
  const face = z + line * 0.42
  for (const side of [-1, 1]) {
    for (const x of [0.025, 0.465])
      m.block(w * side * x, 0, face, line, x < 0.1 ? h * 0.951 : h * 0.61, line, IRON)
    for (const k of [0.085, 0.29, 0.55, 0.744]) {
      const len = (k < 0.74 ? 0.458 : 0.32) * w
      m.block(side * (len / 2 + 0.018 * w), h * k, face + 0.01, len, line * 1.43, line, IRON)
      if (grand && m.near) {
        for (let i = 1; i <= 5; i++)
          m.block(
            (side * len * i) / 5,
            h * k + line * 0.29,
            face + line * 0.6,
            line * 0.48,
            line * 0.48,
            line * 0.33,
            GOLD,
          )
      }
    }
    if (grand && m.near) {
      const x = side * w * 0.104,
        y = h * 0.424,
        r = 0.055 * w
      // Continuous round knocker attached to a darker mounting boss.
      const radial = 22,
        tube = 7
      const ringPoint = (i: number, j: number): Point => {
        const a = (TAU * i) / radial,
          b = (TAU * j) / tube
        const radius = r + 0.314 * line * Math.cos(b)
        return [
          x + radius * Math.cos(a),
          y + radius * Math.sin(a),
          face + line * 0.98 + 0.314 * line * Math.sin(b),
        ]
      }
      for (let i = 0; i < radial; i++)
        for (let j = 0; j < tube; j++)
          m.face(ringPoint(i, j), ringPoint(i + 1, j), ringPoint(i + 1, j + 1), ringPoint(i, j + 1), GOLD)
      m.block(
        x,
        y + r - 0.37 * line,
        face + 0.51 * line,
        1.21 * line,
        1.02 * line,
        1.38 * line,
        IRON,
        0.08 * line,
      )
      m.block(
        x,
        y + r - 0.26 * line,
        face + 1.26 * line,
        0.84 * line,
        0.77 * line,
        0.25 * line,
        GOLD,
        0.057 * line,
      )
    }
  }
}

export function merlons(m: Mason, width: number, height: number, d: number, count: number) {
  const pitch = width / count
  for (let i = 0; i < count; i++) {
    const x = pitch * (i + 0.5) - width / 2
    m.block(x, 0, 0, pitch * 0.57, height, d)
    if (m.near) m.block(x, height, 0, pitch * 0.62, height * 0.12, d + height * 0.13, PALE, height * 0.05)
  }
}

export function standardPole(m: Mason, x: number, y: number, z: number, size: number) {
  m.drum(x, y, z, size * 0.015, size * 1.29, WALNUT, 8, size * 0.011)
  m.drum(x, y + size * 1.28, z, size * 0.038, size * 0.121, GOLD, 8, 0.01)
  m.drum(x, y, z, size * 0.094, size * 0.078, IRON, 8, 0.055 * size)
}
