import * as THREE from 'three/webgpu'
import { Model, brass, darkOak, iron, linen, oak, part, random, red, rope, teal, tiers } from './model'
import type { Point } from './model'
import { amphora, barrel, wheel } from './props'

const fur = [0xb57242, 0xcc955f, 0x915937]
const cloth = [red, teal, 0x944b29]
const hoof = 0x362628
const mane = 0x362022

// The front feet, hind feet, neck and axles each have a joint at their
// anatomical pivot. The complete distant silhouette is one static draw.
function animalLeg(
  group: THREE.Group,
  far: Model,
  camel: boolean,
  color: number,
  z: number,
  side: number,
  front: boolean,
  index: number,
) {
  const m = new Model()
  const x = side * (camel ? 0.205 : 0.217)
  const h = camel ? 1.65 : 1.28,
    shin = camel ? 0.74 : 0.59
  const dz = front ? 0.095 : -0.1
  const knee = z + (front ? 0.04 : -0.11)
  m.body(
    [
      [x, 0.12, z + dz, 0.061, 0.06],
      [x, 0.21, z + dz - 0.05, 0.074, 0.081],
      [x, shin - 0.105, knee, 0.052, 0.059],
      [x, shin, knee, 0.073, 0.092],
      [x, shin + 0.1, knee, 0.071, 0.073],
      [x, h * 0.69, z + (front ? -0.058 : 0.092), 0.102, 0.135],
      [x, h * 0.85, z + (front ? -0.09 : 0.079), 0.161, 0.245],
      [x, h, z, 0.168, 0.26],
      [x, h + 0.195, z - 0.04, 0.085, 0.139],
      [x, h + 0.221, z - 0.055, 0.02, 0.04],
    ],
    color,
    10,
    'y',
  )
  m.body(
    [
      [x, 0.015, z + dz + 0.042, 0.098, 0.133],
      [x, 0.09, z + dz + 0.013, 0.09, 0.113],
      [x, 0.15, z + dz - 0.015, 0.065, 0.068],
    ],
    hoof,
    10,
    'y',
  )
  if (camel) {
    m.oval([x, 0.081, z + dz + 0.103], [0.081, 0.065, 0.092], color, 8)
    m.oval([x, shin, knee + 0.053], [0.046, 0.061, 0.046], color, 7)
  }
  far.tube(
    [
      [x, h, z],
      [x, shin, knee],
      [x, 0.01, z + dz],
    ],
    [0.16, 0.088, 0.078],
    color,
    5,
  )
  part(group, 'leg' + index, m, [x, h, z])
}

function head(near: THREE.Group, far: Model, camel: boolean, color: number, base: number) {
  const m = new Model()
  const x = 0,
    y = camel ? 2.68 : 2.03,
    z = base + (camel ? 1.57 : 1.21)
  const neck: Point[] = camel
    ? [
        [0, 1.64, base + 0.65],
        [0, 1.62, base + 0.94],
        [0, 1.76, base + 1.23],
        [0, 2.12, base + 1.35],
        [0, 2.52, base + 1.38],
        [0, y, z],
      ]
    : [
        [0, 1.31, base + 0.48],
        [0, 1.57, base + 0.69],
        [0, 1.83, base + 0.86],
        [0, 2.04, base + 1.036],
        [0, y, z],
      ]
  const radii = camel ? [0.33, 0.27, 0.205, 0.16, 0.141, 0.145] : [0.344, 0.312, 0.26, 0.188, 0.18]
  m.tube(neck, radii, color, 14)
  far.tube(neck, radii, color, 6)
  const drop = camel ? 0.104 : 0.365
  const muzzle = z + (camel ? 0.465 : 0.392)
  m.body(
    [
      [x, y + 0.014, z - 0.184, 0.031, 0.045],
      [x, y, z - 0.07, 0.142, 0.167],
      [x, y - 0.005, z + 0.077, 0.171, 0.181],
      [x, y - drop * 0.39, z + 0.216, 0.115, 0.126],
      [x, y - drop * 0.88, muzzle - 0.065, 0.115, 0.12],
      [x, y - drop, muzzle, 0.121, 0.107],
    ],
    color,
    14,
  )
  m.oval([0, y - drop, muzzle + 0.015], [0.134, 0.106, 0.105], camel ? 0x93613f : 0x42282a)
  m.oval([0, y - drop - 0.074, muzzle - 0.043], [0.109, 0.06, 0.109], color)
  far.tube(
    [
      [0, y, z - 0.065],
      [0, y + 0.011, z + 0.11],
      [0, y - drop, muzzle + 0.1],
    ],
    [0.15, 0.21, 0.126],
    color,
    7,
  )
  for (const s of [-1, 1]) {
    m.tube(
      [
        [s * 0.105, y + 0.102, z - 0.038],
        [s * 0.144, y + 0.191, z - 0.055],
        [s * 0.17, y + (camel ? 0.269 : 0.322), z - 0.096],
      ],
      [0.045, 0.061, 0.011],
      color,
      9,
    )
    m.tube(
      [
        [s * 0.138, y + 0.166, z],
        [s * 0.164, y + 0.247, z - 0.06],
      ],
      [0.026, 0.012],
      darkOak,
    )
    m.oval([s * 0.15, y + 0.046, z + 0.109], [0.026, 0.029, 0.034], 0x221617, 9)
    m.oval([s * 0.168, y + 0.057, z + 0.12], [0.009, 0.008, 0.007], linen, 6)
    m.oval([s * 0.084, y - drop + 0.03, muzzle + 0.084], [0.022, 0.016, 0.027], 0x302324, 7)
    m.tube(
      [
        [s * 0.091, y - drop - 0.053, muzzle + 0.064],
        [s * 0.102, y - drop - 0.073, muzzle - 0.056],
      ],
      0.009,
      hoof,
      5,
    )
    m.tube(
      [
        [s * 0.113, y + 0.107, z - 0.12],
        [s * 0.169, y - 0.021, z + 0.026],
        [s * 0.124, y - drop * 0.82, muzzle - 0.037],
        [0, y - drop - 0.13, muzzle - 0.062],
      ],
      0.019,
      darkOak,
    )
    m.ring([s * 0.137, y - drop * 0.83, muzzle - 0.042], 0.041, 0.009, brass, 'x', 10)
    m.tube(
      [
        [s * 0.14, y - drop * 0.83, muzzle - 0.042],
        [s * 0.228, y - drop - 0.246, z - 0.065],
        [s * 0.284, camel ? 1.86 : 1.539, base + 0.9],
        [s * 0.4, camel ? 1.75 : 1.44, base + 0.322],
      ],
      0.013,
      rope,
    )
  }
  m.tube(
    [
      [-0.129, y - drop * 0.85, muzzle - 0.049],
      [0, y - drop * 0.85 + 0.121, muzzle - 0.045],
      [0.129, y - drop * 0.85, muzzle - 0.049],
    ],
    0.022,
    red,
  )
  if (!camel) {
    for (const s of [-1, 1])
      m.tube(
        [
          [s * 0.021, 2.115, base + 1.143],
          [s * 0.088, 2.136, base + 0.915],
          [s * 0.094, 1.959, base + 0.632],
          [s * 0.121, 1.675, base + 0.399],
        ],
        [0.057, 0.093, 0.113, 0.056],
        mane,
        10,
      )
    m.tube(
      [
        [0, y + 0.109, z + 0.144],
        [0, y + 0.032, z + 0.242],
        [0, y - 0.239, muzzle + 0.027],
      ],
      [0.057, 0.041, 0.014],
      linen,
    )
  }
  part(near, 'head', m, neck[0])
}

function saddle(m: Model, accent: number) {
  // A woven saddle cloth draped over the hump, edged with geometric embroidery.
  for (const i of [-1, 1]) {
    const p = (x: number, y: number, z: number): Point => [i * x, y, z]
    const rows = [
      [0, 2.53],
      [0.32, 2.34],
      [0.475, 1.95],
      [0.516, 1.56],
      [0.504, 1.235],
    ]
    for (let j = 0; j < rows.length - 1; j++) {
      const [x, y] = rows[j],
        [u, v] = rows[j + 1]
      m.panel(p(x, y, -0.585), p(x, y, 0.526), p(u, v, 0.526), p(u, v, -0.585), accent)
      for (const z of [-0.542, 0.49]) {
        m.tube([p(x + 0.009, y, z), p(u + 0.009, v, z)], 0.032, brass)
      }
    }
    for (let j = 0; j < 8; j++) {
      const z = -0.526 + j * 0.136
      m.tube(
        [p(0.51, 1.235, z), p(0.5, 1.16, z), p(0.487, 1.145, z + 0.014)],
        [0.016, 0.026, 0.009],
        j % 2 ? brass : linen,
        5,
      )
      m.panel(
        p(0.518, 1.365, z),
        p(0.52, 1.453, z + 0.056),
        p(0.518, 1.365, z + 0.118),
        p(0.52, 1.276, z + 0.056),
        j % 2 ? linen : brass,
      )
    }
    m.tube([p(0.512, 1.255, -0.574), p(0.512, 1.255, 0.52)], 0.023, linen)
    m.oval(p(0.59, 1.826, -0.137), [0.245, 0.33, 0.46], 0xc59b65)
    for (const z of [-0.379, 0.117]) {
      m.tube(
        [p(0.256, 2.414, z), p(0.691, 2.134, z), p(0.824, 1.905, z), p(0.793, 1.666, z), p(0.613, 1.48, z)],
        0.041,
        darkOak,
      )
      m.box(p(0.821, 1.844, z), [0.023, 0.105, 0.106], brass)
    }
    m.tube(
      [p(0.224, 2.418, -0.137), p(0.614, 2.145, -0.137), p(0.624, 2.256, -0.165)],
      [0.068, 0.072, 0.111],
      linen,
      9,
    )
    m.oval(p(0.628, 1.997, 0.324), [0.077, 0.091, 0.073], brass, 8)
  }
  m.tube(
    [
      [-0.52, 2.465, -0.285],
      [0.52, 2.465, -0.285],
    ],
    0.178,
    teal,
    14,
  )
  for (const x of [-0.39, 0.39]) m.ring([x, 2.465, -0.285], 0.18, 0.029, rope, 'x')
  amphora(m, 0.581, 1.51, 0.421, 0.46)
}

function hayCart(near: THREE.Group, far: Model) {
  const m = new Model()
  const rand = random(491)
  for (let j = 0; j < 7; j++) {
    m.box([(j - 3) * 0.214, 0.786, -1.727], [0.208, 0.102, 2.78], oak)
  }
  for (const side of [-1, 1]) {
    m.beam([side * 0.614, 0.687, -3.215], [side * 0.478, 1.169, 2.405], 0.115, 0.147, darkOak)
    for (let j = 0; j < 5; j++) {
      const x = side * (0.764 + 0.03 * j)
      const y = 0.882 + 0.139 * j
      const z = -1.727 + side * (1.354 + 0.036 * j)
      m.box([x, y, -1.727], [0.075, 0.133, 2.76 + 0.066 * j], j % 2 ? oak : 0x91653c)
      m.box([0, y, z], [1.48 + 0.068 * j, 0.133, 0.08], j % 2 ? 0x946339 : oak)
    }
    for (const z of [-3.01, -1.76, -0.425]) {
      m.beam([side * 0.795, 0.725, z], [side * 0.972, 1.615, z], 0.081, 0.127, darkOak)
      for (const y of [0.915, 1.408]) {
        m.oval([side * (0.873 + (y - 0.91) * 0.204), y, z], [0.033, 0.027, 0.029], iron, 7)
      }
    }
    m.tube(
      [
        [side * 0.482, 1.192, 2.167],
        [side * 0.385, 1.611, 2.157],
        [side * 0.204, 1.777, 2.109],
        [0, 1.786, 2.086],
      ],
      0.058,
      darkOak,
    )
    m.tube(
      [
        [side * 0.452, 1.133, 1.591],
        [side * 0.413, 1.491, 1.591],
        [0, 1.725, 1.591],
      ],
      0.055,
      red,
    )
    far.beam([side * 0.579, 0.8, -0.58], [side * 0.451, 1.11, 2.21], 0.14, 0.127, darkOak)
  }
  for (const z of [-2.658, -0.801]) {
    const wheels = new Model()
    m.tube(
      [
        [-1.139, 0.602, z],
        [1.139, 0.602, z],
      ],
      0.082,
      iron,
    )
    for (const side of [-1, 1]) {
      wheel(wheels, side * 1.044, 0.602, z, 0.596)
      far.tube(
        [
          [side * 0.918, 0.6, z],
          [side * 1.086, 0.6, z],
        ],
        0.58,
        darkOak,
        8,
      )
    }
    part(near, z < -1 ? 'wheel0' : 'wheel1', wheels, [0, 0.602, z])
  }
  barrel(m, 0.351, 1.071, -0.692, 0.847)
  for (const z of [-2.583, -1.553]) {
    for (let j = 0; j < 3; j++) {
      const x = (j - 1) * 0.484,
        y = 1.742 + 0.328 * (j % 2)
      m.oval([x, y, z], [0.349, 0.361, 0.68], j % 2 ? 0xd6a552 : 0xbf8734, 10)
      for (let i = 0; i < 17; i++) {
        const dx = x + (rand() - 0.5) * 0.45
        const dy = y + 0.264 + 0.081 * rand()
        m.tube(
          [
            [dx, dy - 0.195, z - 0.678 * rand()],
            [dx, dy, z],
            [dx + (rand() - 0.5) * 0.246, dy - rand() * 0.23, z + 0.458 + rand() * 0.245],
          ],
          [0.018, 0.027, 0.014],
          i % 2 ? 0xe3c77e : 0xcda45a,
          3,
        )
      }
    }
    m.tube(
      [
        [-0.787, 1.502, z],
        [-0.782, 1.849, z],
        [-0.317, 2.257, z],
        [0, 2.493, z],
        [0.317, 2.257, z],
        [0.782, 1.849, z],
        [0.787, 1.502, z],
      ],
      0.035,
      rope,
    )
  }
  far.box([0, 1.146, -1.727], [1.766, 0.786, 3.077], oak)
  far.oval([0, 1.657, -1.81], [0.891, 0.713, 1.481], 0xd4aa54, 8)
  part(near, 'cart', m)
}

export function caravan(camel: boolean, variant: number) {
  const near = new THREE.Group(),
    m = new Model(),
    far = new Model()
  const color = camel ? fur[variant] : 0x78412b
  const z = camel ? 0 : 1.479,
    y = camel ? 1.656 : 1.284
  m.body(
    [
      [0, y + 0.04, z - 1.085, 0.071, 0.139],
      [0, y + 0.041, z - 0.943, 0.254, 0.301],
      [0, y, z - 0.741, 0.363, 0.417],
      [0, y, z - 0.402, 0.397, 0.401],
      [0, y - 0.026, z - 0.084, 0.446, 0.423],
      [0, y, z + 0.476, 0.421, 0.433],
      [0, y, z + 0.659, 0.391, 0.424],
      [0, y, z + 0.875, 0.295, 0.324],
      [0, y, z + 0.979, 0.072, 0.185],
    ],
    color,
    16,
  )
  far.oval([0, y, z], [0.493, 0.494, 1.106], color, 9)
  m.tube(
    [
      [0, y + 0.139, z - 0.938],
      [0, y, z - 1.114],
      [0.044, y - 0.561, z - 1.214],
      [0.063, y - 0.87, z - 1.275],
      [0.029, y - 1.099, z - 1.384],
    ],
    camel ? [0.054, 0.061, 0.035, 0.061, 0.017] : [0.089, 0.114, 0.141, 0.132, 0.039],
    camel ? darkOak : mane,
    9,
  )
  if (camel) {
    m.oval([0, y + 0.38, -0.098], [0.353, 0.516, 0.629], color)
    saddle(m, cloth[variant])
    far.oval([0, y + 0.437, -0.087], [0.431, 0.621, 0.671], cloth[variant], 7)
    far.box([0, 1.737, -0.037], [1.49, 0.673, 0.967], 0xb48f64)
  } else {
    hayCart(near, far)
  }
  head(near, far, camel, color, z)
  for (let i = 0; i < 4; i++) {
    const front = i < 2
    animalLeg(near, far, camel, color, z + (front ? 0.658 : -0.712), i % 2 ? 1 : -1, front, i)
  }
  part(near, 'body', m)
  return tiers(near, far, camel ? 90 : 114, 1400)
}

export function villager(variant: number) {
  const near = new THREE.Group(),
    m = new Model(),
    far = new Model()
  const skin = [0xc18c65, 0xb57955, 0xd6986f][variant]
  const coat = cloth[variant],
    sash = variant === 0 ? teal : 0xc38441
  for (const side of [-1, 1]) {
    const x = side * 0.112
    const leg = new Model()
    leg.tube(
      [
        [x, 0.123, 0.028],
        [x, 0.353, -0.024],
        [x, 0.56, 0.034],
        [x, 0.78, 0.025],
      ],
      [0.068, 0.113, 0.117, 0.107],
      0x614534,
      9,
    )
    leg.oval([x, 0.071, 0.044], [0.077, 0.068, 0.155], darkOak, 8)
    leg.tube(
      [
        [x, 0.083, 0],
        [x, 0.199, 0],
      ],
      [0.078, 0.09],
      darkOak,
      8,
    )
    part(near, side < 0 ? 'leg0' : 'leg1', leg, [x, 0.745, 0])
    const arm = new Model()
    arm.tube(
      [
        [side * 0.183, 1.334, 0],
        [side * 0.244, 1.262, 0],
        [side * 0.264, 1.071, -0.019],
        [side * 0.289, 0.884, 0.109],
      ],
      [0.089, 0.09, 0.075, 0.089],
      coat,
      10,
    )
    arm.tube(
      [
        [side * 0.283, 0.927, 0.076],
        [side * 0.29, 0.877, 0.112],
      ],
      [0.094, 0.09],
      brass,
    )
    arm.oval([side * 0.288, 0.824, 0.148], [0.046, 0.081, 0.061], skin, 8)
    part(near, side < 0 ? 'arm0' : 'arm1', arm, [side * 0.184, 1.335, 0])
    far.tube(
      [
        [x, 0, 0.06],
        [x, 0.713, 0],
      ],
      [0.084, 0.116],
      darkOak,
      5,
    )
  }
  m.body(
    [
      [0, 0.531, 0, 0.257, 0.191],
      [0, 0.648, 0, 0.254, 0.173],
      [0, 0.955, 0, 0.181, 0.124],
      [0, 1.046, 0, 0.178, 0.128],
      [0, 1.254, 0, 0.212, 0.132],
      [0, 1.361, 0, 0.212, 0.125],
      [0, 1.423, 0, 0.114, 0.089],
    ],
    coat,
    14,
    'y',
  )
  m.body(
    [
      [0, 0.955, 0, 0.19, 0.142],
      [0, 1.068, 0, 0.189, 0.14],
    ],
    sash,
    14,
    'y',
  )
  m.body(
    [
      [0, 0.543, 0, 0.26, 0.193],
      [0, 0.579, 0, 0.26, 0.193],
    ],
    brass,
    14,
    'y',
  )
  m.tube(
    [
      [-0.075, 1.409, 0.068],
      [0.061, 1.222, 0.139],
      [0.056, 1.038, 0.14],
    ],
    0.015,
    brass,
  )
  m.oval([-0.115, 0.943, 0.124], [0.074, 0.093, 0.053], darkOak, 10)
  m.lathe(
    0,
    0,
    [
      [1.35, 0.062],
      [1.541, 0.074],
    ],
    skin,
    9,
  )
  m.oval([0, 1.593, 0.017], [0.113, 0.153, 0.117], skin)
  m.oval([0, 1.57, 0.128], [0.02, 0.039, 0.028], skin, 8)
  if (variant !== 2) {
    m.body(
      [
        [0, 1.363, 0.112, 0.037, 0.012],
        [0, 1.461, 0.093, 0.089, 0.071],
        [0, 1.519, 0.055, 0.108, 0.083],
        [0, 1.552, 0.046, 0.108, 0.078],
      ],
      mane,
      10,
      'y',
    )
  }
  for (const s of [-1, 1]) {
    m.oval([s * 0.046, 1.602, 0.124], [0.013, 0.008, 0.009], mane, 7)
    m.tube(
      [
        [s * 0.017, 1.622, 0.128],
        [s * 0.069, 1.632, 0.112],
      ],
      0.008,
      mane,
      5,
    )
  }
  m.oval([0, 1.721, -0.019], [0.151, 0.113, 0.151], linen)
  for (let i = 0; i < 3; i++)
    m.ring([0, 1.669 + i * 0.038, -0.02], 0.134 - i * 0.006, 0.031, i === 1 ? 0xc79d73 : linen)
  m.tube(
    [
      [0, 1.699, -0.113],
      [-0.035, 1.479, -0.109],
      [0, 1.304, -0.151],
    ],
    [0.077, 0.053, 0.039],
    linen,
    7,
  )
  far.lathe(
    0,
    0,
    [
      [0.434, 0.279],
      [1.046, 0.199],
      [1.36, 0.253],
      [1.45, 0.135],
    ],
    coat,
    8,
  )
  far.oval([0, 1.569, 0], [0.158, 0.178, 0.173], skin, 6)
  far.oval([0, 1.728, 0], [0.174, 0.122, 0.184], linen, 6)
  part(near, 'body', m)
  return tiers(near, far, 65, 575)
}
