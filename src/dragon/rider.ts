import { Gait, shinLength, thighLength } from './gait'
import * as THREE from 'three/webgpu'
import { Surface, sides, vec, type XYZ } from './sculpt'
import type { Joint, Pose } from './rig'
import { Rein } from './reins'
import type { Spine } from './spine'
import { hem } from './tissue'

const suit = () => ({
  steel: new Surface(),
  gold: new Surface(),
  leather: new Surface(),
  cloth: new Surface(),
  dark: new Surface(),
})
type Batches = ReturnType<typeof suit>
type Finish = Record<keyof Batches, THREE.MeshStandardMaterial>

function assemble(label: string, surfaces: Batches, finish: Finish) {
  const group = new THREE.Group()
  group.name = label
  for (const key of Object.keys(surfaces) as (keyof Batches)[]) {
    if (!surfaces[key].count) continue
    const part = new THREE.Mesh(surfaces[key].build(false), finish[key])
    part.castShadow = true
    group.add(part)
  }
  return group
}

function ring(s: Surface, pos: XYZ, radius: number, metal: number, rotation: XYZ = [0, 0, 0]) {
  s.shape(new THREE.TorusGeometry(radius, metal, 7, 21), pos, [1, 1, 1], 0, 1, rotation)
}

function saddle(finish: Finish) {
  const b = suit()
  b.leather.oval([0, 1.064, -1.43], [0.663, 0.118, 0.818], 0, 0.62, [0, 0, 0], 20)
  b.leather.oval([0, 1.151, -1.41], [0.49, 0.084, 0.61], 0, 1.31)
  for (const s of sides) {
    b.leather.sweep(
      [
        [0, 1.13, -1.968, 0.17],
        [s * 0.491, 1.021, -1.9, 0.214],
        [s * 0.81, 0.65, -1.597, 0.168],
        [s * 0.92, 0.232, -1.46, 0.164],
      ],
      0,
      { shade: (_, a) => 0.79 + 0.262 * Math.cos(a * 4) },
    )
    for (const z of [-1.901, -1.073]) {
      b.leather.sweep(
        [
          [s * 0.347, 1.11, z, 0.101],
          [s * 0.778, 0.774, z, 0.098],
          [s * 1.001, 0.123, z, 0.099],
          [s * 0.832, -0.503, z, 0.112],
          [s * 0.273, -1.026, z, 0.101],
          [0, -1.062, z, 0.099],
        ],
        0,
        { sides: 8, steps: 4, shade: () => 0.618 },
      )
      ring(b.gold, [s * 0.812, 0.823, z], 0.094, 0.018, [0, s * 0.749, 0])
      for (let i = 0; i < 5; i++) {
        b.gold.oval(
          [s * (0.601 + i * 0.072), 1.071 - 0.068 * i, z + 0.025],
          [0.029, 0.029, 0.027],
          0,
          1.29,
          [0, 0, 0],
          7,
        )
      }
    }
    ring(b.steel, [s * 0.729, 0.761, -1.487], 0.14, 0.022, [0, Math.PI / 2, 0])
    b.leather.sweep(
      [
        [s * 0.581, 1.047, -1.471, 0.047],
        [s * 0.73, 0.859, -1.478, 0.057],
        [s * 0.74, 0.758, -1.46, 0.036],
      ],
      0,
    )
  }
  b.leather.sweep(
    [
      [-0.524, 1.102, -0.943, 0.115],
      [-0.347, 1.237, -0.91, 0.131],
      [0, 1.298, -0.872, 0.157],
      [0.347, 1.237, -0.91, 0.131],
      [0.524, 1.102, -0.943, 0.115],
    ],
    0,
  )
  return assemble('Saddle and cinches', b, finish)
}

function torso(finish: Finish) {
  const b = suit()
  // Breastplate, waist lames and belt.
  b.steel.sweep(
    [
      [0, -0.056, 0, 0.174, 0.122],
      [0, 0.113, -0.003, 0.159, 0.123],
      [0, 0.362, -0.021, 0.238, 0.181],
      [0, 0.52, -0.021, 0.259, 0.134],
      [0, 0.624, -0.032, 0.122, 0.096],
    ],
    0,
    { sides: 18, up: vec(0, 0, 1), ridge: (_, a) => 1 + 0.042 * Math.cos(a * 6) },
  )
  for (let i = 0; i < 4; i++) {
    b.steel.oval(
      [0, 0.1 + 0.044 * i, -0.016],
      [0.201 - 0.005 * i, 0.057, 0.156],
      0,
      0.583 + 0.085 * i,
      [0, 0, 0],
      15,
    )
  }
  b.leather.oval([0, 0.093, -0.01], [0.218, 0.062, 0.181], 0)
  b.dark.oval([0, -0.009, 0], [0.237, 0.145, 0.167], 0)
  b.cloth.sweep(
    [
      [0, -0.171, 0, 0.282, 0.217],
      [0, -0.044, 0, 0.265, 0.187],
      [0, 0.056, 0, 0.201, 0.144],
    ],
    0,
    { up: vec(0, 0, 1), sides: 18, ridge: (_, a) => 1 + 0.064 * Math.cos(6 * a) },
  )
  for (let i = -2; i <= 2; i++) {
    b.steel.oval([i * 0.091, -0.056, -0.197 + i * i * 0.014], [0.057, 0.122, 0.023], 0, 0.676, [
      0,
      -0.17 * i,
      0.12 * i,
    ])
    b.gold.oval([i * 0.091, 0.025, -0.216 + i * i * 0.014], [0.011, 0.011, 0.01], 0, 1.12, [0, 0, 0], 6)
  }
  b.gold.shape(new THREE.BoxGeometry(), [0, 0.088, -0.187], [0.094, 0.064, 0.02], 0)
  b.cloth.oval([0, 0.557, 0.009], [0.253, 0.108, 0.201], 0, 0.81)
  for (const s of sides) {
    b.gold.oval([s * 0.176, 0.537, -0.139], [0.051, 0.051, 0.039], 0, 1.12)
    b.gold.sweep(
      [
        [0, 0.246, -0.177, 0.011],
        [s * 0.113, 0.36, -0.174, 0.013],
        [s * 0.186, 0.514, -0.139, 0.016],
      ],
      0,
      { sides: 6 },
    )
    b.leather.sweep(
      [
        [s * 0.188, 0.026, -0.081, 0.059],
        [s * 0.143, 0.28, 0.127, 0.06],
        [s * 0.201, 0.527, 0.123, 0.057],
      ],
      0,
    )
  }
  // Ribbed conical helm with mail curtain, inlaid brow, visor and nasal guard.
  b.dark.oval([0, 0.754, -0.056], [0.145, 0.132, 0.144], 0, 0.36, [0, 0, 0], 18)
  b.steel.sweep(
    [
      [0, 0.58, -0.048, 0.168, 0.172],
      [0, 0.67, -0.047, 0.162, 0.174],
      [0, 0.747, -0.054, 0.157, 0.177],
    ],
    0,
    { sides: 22, up: vec(0, 0, 1), ridge: (t, a) => 1 + 0.02 * Math.sin(t * 23 + 4 * a) },
  )
  for (const s of sides) {
    for (let i = 1; i <= 4; i++)
      b.dark.oval(
        [s * i * 0.024, 0.698, -0.225 + 0.00194 * i ** 2],
        [0.006, 0.022, 0.009],
        0,
        0.51,
        [0, 0, 0.07 * s],
        6,
      )
  }
  b.steel.sweep(
    [
      [0, 0.792, -0.056, 0.163, 0.178],
      [0, 0.867, -0.049, 0.157, 0.156],
      [0, 0.97, -0.034, 0.074],
      [0, 1.08, -0.017, 0.011],
    ],
    0,
    {
      sides: 24,
      up: vec(0, 0, 1),
      ridge: (_, a) => 1 + 0.064 * Math.sin(a * 8),
    },
  )
  b.gold.sweep(
    [
      [0, 0.782, -0.051, 0.165, 0.178],
      [0, 0.806, -0.05, 0.167, 0.18],
    ],
    0,
    { sides: 22, up: vec(0, 0, 1) },
  )
  b.gold.sweep(
    [
      [0, 0.667, -0.216, 0.011],
      [0, 0.749, -0.232, 0.02],
      [0, 0.852, -0.213, 0.016],
    ],
    0,
  )
  b.gold.oval([0, 1.028, -0.025], [0.044, 0.041, 0.044], 0)
  b.cloth.sweep(
    [
      [0, 1.052, -0.017, 0.032],
      [0, 1.151, 0.058, 0.046],
      [0, 1.124, 0.27, 0.045],
      [0, 1.02, 0.402, 0.001],
    ],
    0,
    { sides: 8, steps: 4 },
  )
  return assemble('Mail, cuirass and gilt helm', b, finish)
}

function cloak(finish: Finish) {
  const b = suit()
  for (let i = 0; i <= 12; i++) {
    for (let j = 0; j <= 18; j++) {
      const t = i / 12,
        u = j / 9 - 1
      const x = u * (0.19 + 0.166 * t)
      const y = t * (-0.742 + 0.114 * Math.abs(u)) + 0.009 * Math.cos(u * 6 * Math.PI)
      const z = 0.077 + t * 0.498 + 0.067 * Math.sin(t * Math.PI) + 0.036 * Math.cos(u * 4 * Math.PI + t)
      const n = b.cloth.vertex(vec(x, y, z), 0, 0.75 + 0.253 * Math.cos(u * 4 * Math.PI + t), u, t)
      if (i && j) b.cloth.quad(n - 20, n - 19, n, n - 1)
    }
  }
  for (const s of sides) {
    b.gold.sweep(
      [
        [0, -0.202, 0.35, 0.014],
        [s * 0.108, -0.299, 0.411, 0.011],
        [0, -0.468, 0.49, 0.012],
      ],
      0,
      { sides: 5 },
    )
  }
  const group = assemble('Crimson cloak', b, finish)
  group.position.set(0, 0.551, 0.114)
  for (const trim of group.children) hem(trim as THREE.Mesh)
  return group
}

function addBow(b: Batches, pos: XYZ) {
  const [x, y, z] = pos
  b.leather.sweep(
    [
      [x, y + 0.027, z + 0.203, 0.04],
      [x, y + 0.04, z - 0.062, 0.036],
      [x, y + 0.041, z - 0.559, 0.029],
    ],
    0,
    { sides: 7 },
  )
  for (const s of sides) {
    b.steel.sweep(
      [
        [x, y + 0.043, z - 0.444, 0.028],
        [x + s * 0.257, y + 0.04, z - 0.4, 0.022],
        [x + s * 0.442, y + 0.044, z - 0.254, 0.009],
      ],
      0,
      { sides: 7 },
    )
    b.dark.sweep(
      [
        [x + s * 0.442, y + 0.044, z - 0.254, 0.005],
        [x, y + 0.063, z - 0.081, 0.005],
      ],
      0,
      { sides: 5 },
    )
  }
  b.gold.sweep(
    [
      [x, y + 0.079, z - 0.082, 0.01],
      [x, y + 0.079, z - 0.637, 0.01],
    ],
    0,
  )
  b.steel.sweep(
    [
      [x, y + 0.079, z - 0.626, 0.025],
      [x, y + 0.079, z - 0.737, 0.001],
    ],
    0,
  )
}

function arm(s: number, foot: boolean, finish: Finish) {
  const b = suit()
  const hand: XYZ = [
    s * (foot && s < 0 ? -0.213 : 0.112),
    foot ? -0.207 : -0.169,
    foot && s < 0 ? -0.597 : -0.441,
  ]
  const elbow: XYZ = [s * 0.134, -0.259, -0.037]
  b.dark.sweep(
    [
      [0, 0, 0, 0.103],
      [...elbow, 0.079],
    ],
    0,
  )
  for (let i = 0; i < 3; i++) {
    b.steel.oval(
      [s * (0.059 - 0.016 * i), -0.118 + 0.061 * i, -0.013],
      [0.122 + 0.008 * i, 0.081, 0.154],
      0,
      0.618 + 0.201 * i,
      [0, 0, s * 0.294],
    )
  }
  b.gold.oval([s * 0.072, 0.003, -0.019], [0.133, 0.039, 0.156], 0, 0.926, [0, 0, s * 0.294])
  b.steel.oval(elbow, [0.098, 0.104, 0.107], 0, 0.83)
  const lower = foot ? b : suit()
  lower.steel.sweep(
    [
      [...elbow, 0.096],
      [hand[0] * 0.61 + elbow[0] * 0.39, -0.244, hand[2] * 0.531, 0.087],
      [...hand, 0.052],
    ],
    0,
    { sides: 11 },
  )
  lower.leather.oval(hand, [0.076, 0.064, 0.086], 0)
  if (s === 1) addBow(lower, hand)
  const group = assemble(s === 1 ? 'Bow arm' : 'Rein arm', b, finish)
  group.position.set(0.183 * s, 0.482, 0)
  const anchor = new THREE.Object3D()
  anchor.position.set(...hand)
  anchor.name = 'Grip ' + s
  const pivot = new THREE.Group()
  if (foot) group.add(anchor)
  else {
    pivot.name = 'Elbow pivot ' + s
    pivot.position.set(...elbow)
    const gauntlet = assemble('Vambrace ' + s, lower, finish)
    gauntlet.position.copy(pivot.position).negate()
    gauntlet.add(anchor)
    pivot.add(gauntlet)
    group.add(pivot)
  }
  return { group, anchor, s, pivot }
}

function articulatedLeg(s: number, finish: Finish) {
  const upper = suit(),
    lower = suit(),
    shoe = suit()
  upper.leather.sweep(
    [
      [0, 0, 0, 0.136],
      [0, -thighLength, 0, 0.106],
    ],
    0,
  )
  upper.steel.sweep(
    [
      [0, -0.041, -0.058, 0.135],
      [0, -0.185, -0.034, 0.142],
      [0, -thighLength, -0.018, 0.099],
    ],
    0,
    { sides: 16 },
  )
  upper.steel.oval([0, -thighLength, -0.023], [0.128, 0.122, 0.141], 0, 0.74)
  upper.gold.oval([0, -thighLength, -0.155], [0.04, 0.04, 0.014], 0)
  lower.leather.sweep(
    [
      [0, 0, 0, 0.095],
      [0, -0.18, 0.018, 0.113],
      [0, -shinLength, 0, 0.078],
    ],
    0,
  )
  lower.steel.sweep(
    [
      [0, -0.042, -0.028, 0.094],
      [0, -0.161, -0.042, 0.103],
      [0, -0.357, -0.028, 0.081],
      [0, -0.41, -0.016, 0.072],
    ],
    0,
    { sides: 14 },
  )
  for (const h of [0.08, 0.34]) {
    const r = h < 0.2 ? 0.117 : 0.089
    lower.leather.sweep(
      [
        [0, -h, -0.021, r],
        [0, -h - 0.032, -0.021, r],
      ],
      0,
    )
    lower.gold.oval([s * r, -h - 0.016, -0.013], [0.013, 0.021, 0.029], 0)
  }
  shoe.leather.oval([0, 0.025, 0.007], [0.089, 0.129, 0.107], 0, 0.78)
  shoe.leather.oval([0, -0.029, -0.075], [0.099, 0.079, 0.174], 0, 0.81)
  shoe.dark.sweep(
    [
      [0, -0.079, 0.066, 0.061],
      [0, -0.079, -0.068, 0.1],
      [0, -0.079, -0.193, 0.084],
      [0, -0.079, -0.237, 0.036],
    ],
    0,
    { sides: 14 },
  )
  const sole = assemble('Boot', shoe, finish)
  // Flatten only the tread, keeping the ankle joint at the origin.
  for (const mesh of sole.children)
    if (mesh instanceof THREE.Mesh && mesh.material === finish.dark) {
      const pos = mesh.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i++) pos.setY(i, -0.084 + (pos.getY(i) + 0.079) * 0.31)
      mesh.geometry.computeVertexNormals()
      mesh.geometry.computeBoundingSphere()
    }
  const thigh = assemble('Cuisses', upper, finish),
    knee = assemble('Greaves', lower, finish)
  thigh.position.x = s * 0.149
  knee.position.y = -thighLength
  sole.position.y = -shinLength
  thigh.add(knee)
  knee.add(sole)
  return { thigh, knee, sole, s }
}

function leg(s: number, finish: Finish) {
  const b = suit()
  const knee: XYZ = [s * 0.39, -0.176, -0.338]
  const ankle: XYZ = [s * 0.681, -0.55, -0.082]
  b.leather.sweep(
    [
      [0, 0, 0, 0.14],
      [...knee, 0.101],
      [...ankle, 0.075],
    ],
    0,
  )
  b.steel.sweep(
    [
      [0, -0.071, -0.068, 0.151],
      [...knee, 0.12],
    ],
    0,
    { sides: 12 },
  )
  b.steel.oval(knee, [0.132, 0.124, 0.121], 0, 0.71)
  b.steel.sweep(
    [
      [...knee, 0.092],
      [(knee[0] + ankle[0]) * 0.5, (knee[1] + ankle[1]) * 0.5, -0.057, 0.109],
      [...ankle, 0.076],
    ],
    0,
    { sides: 11 },
  )
  b.leather.oval([ankle[0], ankle[1] - 0.028, ankle[2] - 0.081], [0.096, 0.086, 0.19], 0)
  const group = assemble('Greaves', b, finish)
  group.position.set(0.118 * s, 0, 0)
  return group
}

function warrior(foot: boolean, finish: Finish) {
  const root = new THREE.Group()
  const body = torso(finish)
  const cape = cloak(finish)
  const legs = foot ? sides.map(s => articulatedLeg(s, finish)) : []
  const arms = sides.map(s => arm(s, foot, finish))
  root.name = foot ? 'Dismounted knight' : 'Rider'
  root.add(body)
  body.add(cape, ...arms.map(a => a.group))
  body.position.y = foot ? 0.97 : 1.246
  body.position.z = foot ? 0 : -1.409
  if (foot) root.add(...legs.map(l => l.thigh))
  else {
    const seat = new THREE.Group()
    seat.name = 'Braced in stirrups'
    seat.position.copy(body.position)
    seat.add(...sides.map(s => leg(s, finish)))
    root.add(seat)
  }
  return { root, body, cape, legs, arms }
}

export class Rider {
  readonly mounted
  readonly onFoot
  readonly saddle
  private readonly reins
  private readonly local = new THREE.Matrix4()
  private readonly ringPos = vec()
  private readonly handPos = vec()

  constructor(
    private readonly root: THREE.Object3D,
    head: Joint,
    patina: THREE.MeshStandardMaterial,
  ) {
    const finish = (color: number, metalness: number, roughness: number) =>
      new THREE.MeshStandardMaterial({
        color,
        metalness,
        roughness,
        vertexColors: true,
        map: patina.map,
        normalMap: patina.normalMap,
        normalScale: new THREE.Vector2(0.47, 0.47),
      })
    const materials = {
      steel: finish(0xb3c4ce, 0.55, 0.29),
      gold: finish(0xd5a158, 0.53, 0.33),
      leather: finish(0x865238, 0.093, 0.619),
      cloth: finish(0x9d212c, 0.051, 0.88),
      dark: finish(0x211b1b, 0.05, 0.71),
    }
    materials.cloth.side = THREE.DoubleSide
    this.mounted = warrior(false, materials)
    this.onFoot = warrior(true, materials)
    this.saddle = saddle(materials)
    root.add(this.saddle, this.mounted.root)
    const rope = new THREE.MeshStandardMaterial({ color: 0x9d6e43, roughness: 0.74, vertexColors: true })
    this.reins = sides.map((s, i) => {
      const anchor = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.035, 8, 18), materials.gold)
      anchor.name = 'Bridle ring ' + s
      anchor.position.set(s * 0.643, 0.617, 0.039)
      anchor.rotation.y = s * 1.17
      head.add(anchor)
      const strand = new Rein(s, rope)
      root.add(strand.mesh)
      return { anchor, strand, hand: this.mounted.arms[i].anchor }
    })
    this.saddle.visible = this.mounted.root.visible = false
    for (const { anchor, strand } of this.reins) anchor.visible = strand.mesh.visible = false
  }

  readonly gait = new Gait()
  private lean = 0
  private breeze = 0

  update(
    dt: number,
    { time, rider, walking, shot, speed, bank, phase, strength, wind = 0, pitch, reset }: Pose,
    spine: Spine,
  ) {
    const riding = rider && !walking
    this.saddle.visible = this.mounted.root.visible = riding
    for (const { anchor, strand } of this.reins) {
      anchor.visible = strand.mesh.visible = riding
      if (!riding || reset) strand.reset()
    }
    if (walking) {
      const { legs, body, cape, arms } = this.onFoot
      const gait = this.gait
      gait.advance(dt, speed, reset)
      for (const { thigh, knee, sole, s } of legs) {
        const pose = gait.leg(s)
        thigh.position.y = gait.hip
        thigh.rotation.x = pose.thigh
        knee.rotation.x = pose.knee
        sole.rotation.x = pose.ankle
      }
      body.rotation.set(-gait.lean, 0.135 * gait.swing, 0.038 * gait.swing, 'YXZ')
      body.position.y = gait.hip + 0.006 * Math.sin(time * 2.21)
      cape.rotation.set(
        -0.142 - gait.lean - 0.012 * Math.abs(speed) + 0.027 * Math.sin(time * 6.3),
        0,
        -0.068 * gait.swing,
      )
      for (const arm of arms) arm.group.rotation.x = 0.172 * shot + arm.s * gait.swing * 0.227
    }
    if (!riding) return
    const { body, cape, arms } = this.mounted
    const bob = Math.sin(phase - 0.7) * strength
    const steer = THREE.MathUtils.clamp(bank * 0.74 + spine.steer * 0.71, -1, 1)
    const rush = THREE.MathUtils.smoothstep(Math.abs(speed), 4, 100)
    this.lean = reset ? steer : THREE.MathUtils.damp(this.lean, steer, 8.5, dt)
    this.breeze = reset ? time * 5 : this.breeze + dt * (5 + 13 * rush + 3 * wind)
    body.rotation.set(
      -0.104 - 0.224 * rush + 0.044 * bob - 0.19 * pitch,
      0.222 * spine.steer,
      -0.33 * this.lean - 0.21 * bank,
    )
    body.position.x = 0.052 * this.lean
    body.position.y = 1.246 + 0.025 * bob + 0.047 * Math.abs(this.lean)
    cape.rotation.set(
      -0.23 - 0.525 * rush - 0.105 * wind + 0.05 * Math.sin(this.breeze),
      -0.26 * this.lean,
      -0.139 * bank,
    )
    const flutter = 0.26 + 0.52 * rush + 0.2 * wind + 0.157 * strength
    for (const trim of cape.children) {
      const shape = (trim as THREE.Mesh).morphTargetInfluences!
      shape[0] = flutter * Math.cos(this.breeze)
      shape[1] = flutter * Math.sin(this.breeze)
    }
    for (const { group, pivot, s } of arms) {
      const pull = Math.max(0, -s * steer)
      const extend = Math.max(0, s * steer)
      group.rotation.set(
        (s === 1 ? shot * 0.31 : 0) + 0.042 * bob - 0.255 * pull + 0.083 * extend,
        0.112 * steer,
        0.161 * bank,
      )
      pivot.rotation.x = 0.57 * pull - 0.155 * extend + 0.063 * bob + 0.071 * strength
      pivot.rotation.y = 0.165 * steer
    }
    this.root.updateWorldMatrix(true, true)
    this.local.copy(this.root.matrixWorld).invert()
    for (const { anchor, strand, hand } of this.reins) {
      this.ringPos.setFromMatrixPosition(anchor.matrixWorld).applyMatrix4(this.local)
      this.handPos.setFromMatrixPosition(hand.matrixWorld).applyMatrix4(this.local)
      strand.update(dt, time, speed, steer, this.handPos, this.ringPos, spine.path, wind)
    }
  }
}
