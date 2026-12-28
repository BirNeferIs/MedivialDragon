import * as T from 'three/webgpu'
import { Model, type Point } from './model'

const shoulder = 0.065
const wrist = 0.44
const socket = 0.035

// Section span, leading and trailing limits in the direction of flight. The
// gull has a swept, pointed hand. The cormorant keeps broader outer primaries.
const sections = [
  [shoulder, 0.094, -0.17],
  [0.19, 0.095, -0.203],
  [0.32, 0.138, -0.166],
  [wrist, 0.167, -0.106],
  [0.548, 0.14, -0.103],
  [0.652, 0.094, -0.112],
  [0.74, 0.028, -0.134],
  [0.812, -0.047, -0.152],
  [0.888, -0.15, -0.174],
]

function wings(m: Model, dark: boolean) {
  const mantle = dark ? 0x374147 : 0xc2ccd7
  const pinion = dark ? 0x171c24 : 0x232733
  let last = 0
  for (const sign of [-1, 1]) {
    let prev = 0
    for (const [j, [span, front, back]] of sections.entries()) {
      const outer = Math.max(0, (span - wrist) / (0.888 - wrist))
      const leading = front + (dark ? 0.084 * outer : 0)
      const trailing = back - (dark ? 0.037 * outer : 0)
      const mark = j < 6 ? mantle : pinion
      const at = (v: number, h: number): Point => [
        sign * span,
        socket + (leading - trailing) * h,
        leading * (1 - v) + trailing * v,
      ]
      const start = m.vertex(at(0, 0), mark)
      m.vertex(at(0.28, 0.12), mark, 1.1)
      m.vertex(at(0.72, 0.065), j === 7 && !dark ? 0xfffbf2 : mark, 0.92)
      last = m.vertex(at(1, -0.03), j < 5 && !dark ? 0xf7f8fd : pinion)
      if (j > 0) {
        for (let k = 0; k < 3; k++) {
          const a = prev + k,
            b = start + k
          if (sign > 0) m.quad(a, b, b + 1, a + 1)
          else m.quad(a, a + 1, b + 1, b)
        }
        // Split the tips to make a fan instead of a single straight edge.
        const feather = j < 5 && !dark ? 0xf6f7f8 : pinion
        const reach = j < 5 ? 0.022 : 0.092 - (j - 5) * 0.013
        last = m.vertex(
          [sign * (span - 0.015 + reach * outer * 0.64), socket - 0.016, trailing - reach],
          feather,
        )
        if (sign > 0) m.tri(prev + 3, start + 3, last)
        else m.tri(prev + 3, last, start + 3)
      }
      prev = start
    }
  }
  return last
}

// Four relative shapes are the sine and (cosine − 1) terms of two rotations.
// This preserves the two bone lengths through a full stroke. The wrist joins
// both panels and carries the outer one even on a deeply folded recovery.
function articulate(g: T.BufferGeometry, last: number) {
  g.morphTargetsRelative = true
  for (const key of ['position', 'normal'] as const) {
    const attrib = g.getAttribute(key)
    const basis = Array.from({ length: 4 }, () => new T.BufferAttribute(new Float32Array(attrib.count * 3), 3))
    for (let i = 0; i <= last; i++) {
      const x = g.attributes.position.getX(i)
      const span = Math.abs(x),
        sign = Math.sign(x)
      const normal = key === 'normal'
      const upper = normal ? Number(span <= wrist) * sign * attrib.getX(i) : Math.min(span, wrist) - shoulder
      const lower = normal ? Number(span > wrist) * sign * attrib.getX(i) : Math.max(0, span - wrist)
      const y = attrib.getY(i) - (normal ? 0 : socket)
      const dy = span <= wrist ? y : 0
      basis[0].setXYZ(i, -sign * dy, upper, 0)
      basis[1].setXYZ(i, sign * upper, dy, 0)
      basis[2].setXYZ(i, -sign * (y - dy), lower, 0)
      basis[3].setXYZ(i, sign * lower, y - dy, 0)
    }
    g.morphAttributes[key] = basis
  }
  g.boundingSphere = new T.Sphere(new T.Vector3(), 1.1)
  return g
}

/** Local +Z is forward. Only the two wing surfaces carry joint weights. */
export function seabird(dark: boolean) {
  const m = new Model()
  const last = wings(m, dark)
  const breast = dark ? 0x243136 : 0xf8f9f8
  const bill = dark ? 0xc98d42 : 0xffba32
  m.body(
    [
      [0, 0.018, -0.235, 0.036, 0.023],
      [0, 0.011, -0.141, 0.085, 0.062],
      [0, 0, 0.035, 0.108, 0.096],
      [0, 0.009, 0.113, 0.081, 0.073],
      [0, 0.033, 0.19, 0.042, 0.038],
    ],
    breast,
    9,
  )
  const neck = dark ? 0.37 : 0.229
  if (dark)
    m.tube(
      [
        [0, 0.021, 0.12],
        [0, 0.014, 0.24],
        [0, 0.067, neck],
      ],
      [0.058, 0.038, 0.035],
      breast,
    )
  m.oval([0, 0.067, neck], [0.064, 0.062, 0.077], breast, 8)
  m.body(
    [
      [0, 0.056, neck + 0.041, 0.035, 0.021],
      [0, 0.052, neck + 0.114, 0.019, 0.016],
      [0, 0.04, neck + 0.139, 0.003, 0.006],
    ],
    bill,
    5,
  )
  for (const side of [-1, 1]) {
    m.oval([side * 0.055, 0.079, neck + 0.02], [0.011, 0.011, 0.011], dark ? 0x60b7ac : 0x23191a, 5)
  }
  for (let i = -3; i <= 3; i++) {
    const width = dark ? 0.024 : 0.035
    const end = (dark ? -0.456 : -0.352) + 0.006 * i * i
    m.panel(
      [0.01 * (i - 1), 0.013, -0.16],
      [0.01 * (i + 1), 0.013, -0.16],
      [width * (i + 0.59), 0.037, end],
      [width * (i - 0.59), 0.037, end],
      dark ? 0x172026 : 0xf1f4fb,
    )
  }
  return articulate(m.geometry(), last)
}
