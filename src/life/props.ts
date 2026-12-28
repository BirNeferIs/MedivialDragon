import * as THREE from 'three/webgpu'
import { Model, brass, darkOak, iron, linen, oak, part, random, red, rope, teal, tiers } from './model'
import type { Point } from './model'

export function wheel(m: Model, x: number, y: number, z: number, radius: number) {
  const r = radius
  m.ring([x, y, z], r * 0.92, r * 0.086, darkOak, 'x', 28)
  m.ring([x, y, z], r * 0.97, r * 0.042, iron, 'x', 28)
  m.tube(
    [
      [x - 0.12, y, z],
      [x + 0.12, y, z],
    ],
    r * 0.185,
    oak,
    10,
  )
  m.tube(
    [
      [x - 0.14, y, z],
      [x + 0.14, y, z],
    ],
    r * 0.11,
    iron,
    8,
  )
  for (let j = 0; j < 10; j++) {
    const a = Math.PI * 0.2 * j
    m.tube(
      [
        [x, y, z],
        [x, y + r * 0.91 * Math.cos(a), z + r * 0.91 * Math.sin(a)],
      ],
      [r * 0.062, r * 0.033],
      j % 2 ? oak : 0x92633d,
    )
  }
}

export function barrel(m: Model, x: number, y: number, z: number, scale = 1) {
  const s = scale
  const profile: [number, number][] = [
    [0, 0.35],
    [0.2, 0.39],
    [0.52, 0.42],
    [0.84, 0.39],
    [1.04, 0.35],
  ]
  m.lathe(
    x,
    z,
    profile.map(([h, r]) => [y + h * s, r * s]),
    oak,
    14,
  )
  for (const [h, r] of [
    [0.06, 0.363],
    [0.27, 0.404],
    [0.78, 0.404],
    [0.98, 0.363],
  ]) {
    m.lathe(
      x,
      z,
      [
        [y + (h - 0.026) * s, r * s],
        [y + (h + 0.026) * s, r * s],
      ],
      iron,
      14,
    )
  }
  for (let i = 0; i < 14; i++) {
    const a = (Math.PI * i) / 7
    m.tube(
      profile.map(([h, r]) => [x + Math.cos(a) * s * r, y + h * s, z + Math.sin(a) * s * r]),
      s * 0.008,
      darkOak,
      3,
    )
  }
}

export function amphora(m: Model, x: number, y: number, z: number, s: number, color = 0xb55f36) {
  const profile: [number, number][] = [
    [0, 0.14],
    [0.12, 0.2],
    [0.43, 0.34],
    [0.65, 0.35],
    [0.79, 0.29],
    [0.86, 0.15],
    [0.95, 0.115],
    [1, 0.14],
  ]
  m.lathe(
    x,
    z,
    profile.map(([h, r]) => [y + h * s, r * s]),
    color,
    14,
  )
  m.ring([x, y + s, z], 0.139 * s, 0.026 * s, color)
  m.tube(
    [
      [x, y + 0.999 * s, z],
      [x, y + 1.002 * s, z],
    ],
    0.112 * s,
    0x241314,
    12,
  )
  m.ring([x, y + 0.65 * s, z], 0.348 * s, 0.018 * s, linen)
  m.ring([x, y + 0.71 * s, z], 0.324 * s, 0.01 * s, darkOak)
  for (const i of [-1, 1]) {
    const d = i * s
    m.tube(
      [
        [x + 0.14 * d, y + 0.935 * s, z],
        [x + 0.35 * d, y + 0.92 * s, z],
        [x + 0.405 * d, y + 0.84 * s, z],
        [x + 0.39 * d, y + 0.76 * s, z],
        [x + 0.32 * d, y + 0.69 * s, z],
      ],
      0.032 * s,
      color,
    )
  }
}

const crudeOil = new THREE.MeshStandardMaterial({
  color: 0x1b1213,
  roughness: 0.15,
  metalness: 0.54,
})

export function well() {
  const near = new THREE.Group(),
    m = new Model(),
    far = new Model()
  const rand = random(27)
  const stones = [0xd3ab7a, 0xb7956b, 0xba8453, 0xd8bb8c, 0xcda176]
  // Staggered limestone ashlar, with an open shaft and a visible oil surface.
  for (let j = 0; j < 5; j++) {
    const count = j === 4 ? 16 : 20
    const r = j === 4 ? 1.685 : 1.618
    const h = 0.288 * j
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5 * (j % 2)) * Math.PI * 2) / count
      const b = a + ((Math.PI * 2) / count) * 0.985
      const c = stones[Math.floor(rand() * stones.length)]
      const top = h + 0.279 + rand() * 0.013
      const point = (angle: number, radius: number, y: number): Point => [
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius,
      ]
      const inner = j === 4 ? 1.17 : 1.225
      const left = point(a, r, h - 0.02),
        right = point(b, r, h - 0.02)
      const tl = point(a, r, top - 0.032),
        tr = point(b, r, top - 0.032)
      const el = point(a, r - 0.032, top),
        er = point(b, r - 0.032, top)
      const il = point(a, inner, top),
        ir = point(b, inner, top)
      m.panel(left, tl, tr, right, c)
      m.panel(tl, el, er, tr, c)
      m.panel(el, il, ir, er, c)
      m.panel(il, point(a, inner, h - 0.02), point(b, inner, h - 0.02), ir, c, 0.55)
    }
  }
  m.lathe(
    0,
    0,
    [
      [-0.75, 1.57],
      [1.23, 1.57],
    ],
    darkOak,
    24,
  )
  const oil = new Model()
  oil.lathe(
    0,
    0,
    [
      [1.23, 1.25],
      [1.28, 1.25],
    ],
    0xffffff,
    28,
  )
  part(near, 'oil', oil, [0, 0, 0], crudeOil)
  for (const i of [-1, 1]) {
    const x = i * 1.48
    m.box([x, 2.46, 0], [0.24, 2.42, 0.25], oak)
    for (const h of [1.6, 2.7, 3.43]) m.box([x, h, 0], [0.265, 0.1, 0.268], iron)
    m.beam([x * 0.58, 3.605, 0], [x, 2.85, 0], 0.16, 0.16, darkOak)
    m.beam([x * 0.9, 1.36, i * 0.92], [x, 2.48, 0], 0.12, 0.12, darkOak)
    far.box([x, 2.46, 0], [0.28, 2.42, 0.28], darkOak)
  }
  for (const model of [m, far]) {
    model.box([0, 3.65, 0], [3.68, 0.25, 0.28], darkOak)
    model.tube(
      [
        [-1.8, 2.72, 0],
        [1.96, 2.72, 0],
      ],
      0.13,
      oak,
      8,
    )
    model.tube(
      [
        [0, 2.7, 0],
        [0, 1.37, 0],
      ],
      0.036,
      rope,
    )
  }
  for (let i = -8; i <= 8; i++) m.ring([i * 0.055, 2.72, 0], 0.151, 0.029, rope, 'x', 12)
  m.tube(
    [
      [1.93, 2.72, 0],
      [1.93, 2.34, 0.31],
      [2.35, 2.34, 0.31],
    ],
    0.064,
    iron,
  )
  barrel(m, -1.95, 0, 0.91, 1.1)
  barrel(m, 1.18, 0, -1.92, 0.91)
  amphora(m, 1.89, 0, 0.94, 1.15)
  amphora(m, 2.24, 0, 0.02, 0.93, 0x955338)
  amphora(m, 1.3, 0, 1.69, 0.83, 0xd48b50)
  m.lathe(
    0,
    0,
    [
      [1.29, 0.2],
      [1.8, 0.26],
    ],
    oak,
    10,
  )
  m.ring([0, 1.78, 0], 0.26, 0.025, iron)
  m.ring([0, 1.33, 0], 0.205, 0.025, iron)
  far.lathe(
    0,
    0,
    [
      [-0.55, 1.61],
      [1.39, 1.61],
    ],
    0xb18c65,
    12,
  )
  far.lathe(
    0,
    0,
    [
      [1.39, 1.18],
      [1.41, 1.18],
    ],
    0x211520,
    12,
  )
  far.oval([1.85, 0.53, 1], [0.59, 0.72, 0.43], 0xb55f36, 6)
  part(near, 'well', m)
  return tiers(near, far, 115)
}

export function sign() {
  const near = new THREE.Group(),
    m = new Model(),
    far = new Model()
  m.lathe(
    0,
    0,
    [
      [-0.24, 0.11],
      [0.42, 0.092],
      [2.48, 0.078],
      [2.55, 0.05],
    ],
    oak,
    9,
  )
  m.ring([0, 0.34, 0], 0.092, 0.014, iron)
  m.ring([0, 2.47, 0], 0.084, 0.014, brass)
  far.box([0, 1.2, 0], [0.17, 2.6, 0.17], darkOak)
  for (let i = 0; i < 3; i++) {
    const d = i === 1 ? -1 : 1
    const y = 2.235 - 0.315 * i,
      z = 0.12
    m.box([0, y, z], [1.12, 0.244, 0.071], i === 1 ? 0x87532f : 0xad7347)
    for (const side of [-1, 1]) {
      const t = z + 0.035 * side
      m.tri(
        m.vertex([0.558 * d, y - 0.122, t], oak),
        m.vertex([0.85 * d, y, t], oak),
        m.vertex([0.558 * d, y + 0.122, t], oak),
      )
      for (const b of [-1, 1]) {
        m.beam([0.55 * d, y + b * 0.112, z], [0.834 * d, y, z], 0.069, 0.021, darkOak)
      }
    }
    for (const s of [-1, 1]) {
      m.box([0, y + 0.094 * s, 0.16], [1.1, 0.012, 0.007], darkOak)
      m.oval([0.046 * s, y, 0.159], [0.015, 0.015, 0.009], iron, 6)
      // Carved waymarkers for the fort, water, and market.
      if (i === 0) {
        m.box([s * 0.31, y - 0.034, 0.163], [0.2, 0.059, 0.013], linen)
        for (const k of [-1, 1]) m.box([s * 0.31 + k * 0.083, y, 0.164], [0.044, 0.133, 0.016], linen)
      } else if (i === 1) {
        for (let j = 0; j < 2; j++)
          m.tube(
            [
              [-0.15, -0.05],
              [-0.06, 0.01],
              [0.02, -0.038],
              [0.12, 0.01],
            ].map(([x, h]) => [s * 0.3 + x, y + h + 0.043 * j, 0.17]),
            0.011,
            linen,
            4,
          )
      } else {
        for (let j = 0; j < 3; j++) m.ring([s * (0.2 + j * 0.105), y, 0.17], 0.044, 0.01, linen, 'z', 4)
      }
    }
    far.box([d * 0.1, y, z], [1.31, 0.27, 0.09], oak)
  }
  part(near, 'sign', m)
  return tiers(near, far, 62, 425)
}

const flameGlow = new THREE.MeshStandardMaterial({
  color: 0xffbf3c,
  emissive: 0xff6e0d,
  emissiveIntensity: 3.9,
  vertexColors: true,
})

export function torch() {
  const near = new THREE.Group(),
    m = new Model(),
    far = new Model()
  m.lathe(
    0,
    0,
    [
      [-0.14, 0.155],
      [0.095, 0.155],
      [0.32, 0.084],
      [1.95, 0.07],
      [2.07, 0.13],
      [2.19, 0.078],
      [2.27, 0.19],
    ],
    iron,
    10,
  )
  m.lathe(
    0,
    0,
    [
      [2.23, 0.15],
      [2.3, 0.235],
    ],
    darkOak,
    10,
  )
  for (const y of [0.29, 1.95, 2.14]) m.ring([0, y, 0], 0.094, 0.02, brass)
  for (let i = 0; i < 10; i++) {
    const a = 0.2 * Math.PI * i,
      x = Math.cos(a),
      z = Math.sin(a)
    m.tube(
      [
        [x * 0.166, 2.246, z * 0.166],
        [x * 0.32, 2.64, z * 0.32],
        [x * 0.34, 2.78, z * 0.34],
      ],
      [0.022, 0.03, 0.003],
      iron,
      5,
    )
    m.tube(
      [
        [x * 0.15, 2.31, z * 0.15],
        [x * 0.21, 2.42 + (i % 2) * 0.12, z * 0.21],
      ],
      0.065,
      i % 2 ? darkOak : oak,
    )
    if (i % 2)
      m.tube(
        [
          [x * 0.08, 1.85, z * 0.08],
          [x * 0.235, 1.95, z * 0.235],
          [x * 0.25, 2.09, z * 0.25],
          [x * 0.18, 2.125, z * 0.18],
          [x * 0.155, 2.033, z * 0.155],
        ],
        0.024,
        iron,
        5,
      )
  }
  m.ring([0, 2.63, 0], 0.32, 0.025, iron)
  m.ring([0, 2.47, 0], 0.255, 0.021, brass)
  far.box([0, 1.25, 0], [0.16, 2.5, 0.16], iron)
  far.lathe(
    0,
    0,
    [
      [2.2, 0.12],
      [2.63, 0.32],
    ],
    iron,
    7,
  )
  part(near, 'torch', m)
  const lod = tiers(near, far, 65)
  const flame = new Model()
  flame.body(
    [
      [0, 2.32, 0, 0.13, 0.13],
      [0, 2.53, 0, 0.2, 0.2],
      [0.035, 2.72, 0, 0.12, 0.12],
      [-0.06, 2.95, 0, 0.072, 0.072],
      [0.125, 3.26, -0.02, 0.008, 0.008],
    ],
    0xffd75d,
    9,
    'y',
  )
  for (const i of [-1, 1]) {
    flame.tube(
      [
        [0, 2.35, 0],
        [i * 0.15, 2.64, -i * 0.09],
        [i * 0.16, 2.9, 0],
      ],
      [0.15, 0.068, 0.006],
      0xfe7f14,
      7,
    )
  }
  const holder = new THREE.Group()
  holder.add(lod)
  const fire = part(holder, 'flame', flame, [0, 2.32, 0], flameGlow)
  fire.castShadow = false
  return holder
}

export function ballista() {
  const near = new THREE.Group(),
    base = new Model(),
    bow = new Model(),
    far = new Model()
  base.lathe(
    0,
    0,
    [
      [-0.13, 1.22],
      [0.19, 1.22],
      [0.24, 1.05],
      [0.48, 1.05],
    ],
    darkOak,
    16,
  )
  base.ring([0, 0.29, 0], 1.072, 0.042, iron)
  base.lathe(
    0,
    0,
    [
      [0.48, 0.72],
      [0.62, 0.72],
      [0.71, 0.55],
      [1.02, 0.33],
    ],
    oak,
  )
  for (const i of [-1, 1]) {
    base.box([i * 0.57, 1.24, 0], [0.23, 1.92, 0.38], oak)
    base.tube(
      [
        [i * 0.47, 1.78, 0],
        [i * 0.76, 1.78, 0],
      ],
      0.19,
      iron,
      9,
    )
    base.ring([i * 0.76, 1.78, 0], 0.15, 0.027, brass, 'x')
    for (const j of [-1, 1]) {
      base.beam([i * 0.58, 1.51, 0], [i * 0.58, 0.32, j * 1.02], 0.145, 0.2, darkOak)
    }
    bow.box([i * 0.245, 1.8, -0.185], [0.195, 0.31, 4.12], oak)
    bow.box([i * 0.245, 1.962, -0.185], [0.177, 0.034, 4.09], brass)
    bow.box([i * 1.065, 1.97, 1.22], [0.19, 1.06, 0.59], darkOak)
    for (let j = 0; j < 9; j++) {
      const a = (Math.PI * 2 * j) / 9
      bow.tube(
        [
          [i * (0.76 + Math.cos(a) * 0.17), 1.52, 1.22 + Math.sin(a) * 0.17],
          [i * (0.76 - Math.sin(a) * 0.17), 2.44, 1.22 + Math.cos(a) * 0.17],
        ],
        0.069,
        rope,
      )
    }
    bow.tube(
      [
        [i * 0.655, 2.05, 1.32],
        [i * 1.45, 2.05, 1.045],
        [i * 2.19, 2.05, 0.52],
        [i * 2.48, 2.05, 0.13],
      ],
      [0.155, 0.13, 0.084, 0.066],
      darkOak,
      9,
    )
    bow.tube(
      [
        [i * 2.47, 2.05, 0.12],
        [0, 2.05, -1.71],
      ],
      0.027,
      rope,
    )
    bow.ring([i * 0.685, 1.82, -1.92], 0.272, 0.045, iron, 'x')
    for (const a of [-0.25, 0.25]) {
      bow.tube(
        [
          [i * 0.695, 1.82 - a, -1.92],
          [i * 0.695, 1.82 + a, -1.92 + 0.15],
        ],
        0.033,
        oak,
      )
    }
    far.beam([i * 2.48, 2.05, 0.18], [0, 2.05, 1.32], 0.29, 0.29, oak)
  }
  for (const y of [1.535, 2.42]) {
    bow.box([0, y, 1.22], [2.37, 0.17, 0.59], oak)
    for (const x of [-1.064, -0.47, 0.47, 1.064]) bow.box([x, y, 1.22], [0.134, 0.193, 0.63], iron)
  }
  bow.tube(
    [
      [-0.78, 1.82, -1.92],
      [0.78, 1.82, -1.92],
    ],
    0.109,
    darkOak,
  )
  bow.tube(
    [
      [0, 2.06, -1.75],
      [0, 2.06, 1.88],
    ],
    0.064,
    oak,
  )
  bow.tube(
    [
      [0, 2.06, 1.82],
      [0, 2.06, 2.14],
      [0, 2.06, 2.55],
    ],
    [0.09, 0.155, 0.006],
    iron,
  )
  bow.tube(
    [
      [0, 2.06, 1.655],
      [0, 2.06, 1.85],
    ],
    0.123,
    red,
  )
  for (const i of [-1, 1]) bow.beam([0, 2.06, -1.11], [i * 0.165, 2.12, -1.64], 0.043, 0.065, teal)
  far.lathe(
    0,
    0,
    [
      [0, 1.24],
      [0.51, 1.12],
      [1.92, 0.48],
    ],
    darkOak,
    8,
  )
  far.box([0, 1.97, 0], [0.73, 0.48, 4.61], oak)
  part(near, 'mount', base)
  part(near, 'bow', bow, [0, 1.78, 0])
  return tiers(near, far, 155)
}
