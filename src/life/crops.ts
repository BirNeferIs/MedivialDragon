import * as THREE from 'three/webgpu'
import { Model, part, random, surface } from './model'
import type { Point } from './model'

type Crop = 'wheat' | 'saffron'
type Blade = { geometry: THREE.BufferGeometry; position: THREE.BufferAttribute; rest: Float32Array }
const plants = new Map<Crop, Blade>()

function blade(
  m: Model,
  x: number,
  z: number,
  y: number,
  direction: number,
  reach: number,
  width: number,
  color: number,
) {
  const dx = Math.cos(direction),
    dz = Math.sin(direction)
  const ax = x + reach * dx * 0.55,
    az = z + reach * dz * 0.55
  const a = m.vertex([x, 0, z], color, 0.45)
  const b = m.vertex([ax + width * dz, y * 0.77, az - width * dx], color)
  const c = m.vertex([ax - width * dz, y * 0.77, az + width * dx], color)
  const d = m.vertex([x + reach * dx, y, z + reach * dz], color, 1.35)
  m.tri(a, b, c)
  m.tri(c, b, d)
}

function wheat() {
  const m = new Model()
  for (let j = 0; j < 4; j++) {
    const a = j * 2.47,
      x = Math.cos(a) * 0.177,
      z = Math.sin(a) * 0.18
    const y = 0.94 + 0.073 * Math.cos(a)
    blade(m, x, z, y * 0.9, a, 0.219, 0.046, 0xbca443)
    blade(m, x, z, y * 0.76, a + 2.4, 0.249, 0.038, 0x9b8d33)
    for (let side = 0; side < 2; side++) {
      const dx = Math.cos((side * Math.PI) / 2 + a),
        dz = Math.sin((side * Math.PI) / 2 + a)
      const point = (offset: number, h: number): Point => [x + offset * dx + 0.056 * h, h, z + offset * dz]
      m.panel(point(-0.018, 0), point(0.018, 0), point(0.013, y), point(-0.013, y), 0xe8bd58)
      m.panel(
        point(0, y - 0.148),
        point(0.051, y),
        point(0.008, y + 0.248),
        point(-0.051, y + 0.018),
        side ? 0xeab650 : 0xffdb7d,
      )
    }
    for (const d of [-1, 1]) {
      m.tri(
        m.vertex([x + 0.051, y, z], 0xc19746),
        m.vertex([x + 0.061, y + 0.095, z + d * 0.051], 0xeec66e),
        m.vertex([x + 0.098, y + 0.266, z + d * 0.111], 0xffe4a2),
      )
    }
  }
  return m.geometry()
}

function saffron() {
  const m = new Model()
  for (let j = 0; j < 3; j++) {
    const a = j * 2.094,
      x = Math.cos(a) * 0.168,
      z = Math.sin(a) * 0.173
    const y = 0.236 + 0.043 * Math.sin(a)
    blade(m, x, z, y * 1.28, a, 0.259, 0.031, 0x698237)
    blade(m, x, z, y * 1.36, a + 1.96, 0.208, 0.023, 0x506424)
    blade(m, x, z, y * 0.89, a + 3.14, 0.054, 0.029, 0x93a749)
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI * i) / 3 + j
      const dx = Math.cos(angle),
        dz = Math.sin(angle),
        r = i % 2 ? 0.097 : 0.123
      const color = i % 2 ? 0xbb71ec : 0x9d45ca
      const p = (w: number, h: number, d: number): Point => [x + dx * d - dz * w, y + h, z + dz * d + dx * w]
      const base = m.vertex(p(0, -0.086, 0), 0x783391)
      const left = m.vertex(p(-0.064, 0.115, r * 0.761), color)
      const right = m.vertex(p(0.064, 0.115, r * 0.761), color)
      const tip = m.vertex(p(0, i % 2 ? 0.204 : 0.179, r), 0xefbeff)
      m.tri(base, left, right)
      m.tri(right, left, tip)
    }
    m.tri(
      m.vertex([x, y, z], 0x94210b),
      m.vertex([x + 0.039, y + 0.212, z], 0xf3a41c),
      m.vertex([x - 0.02, y + 0.188, z + 0.018], 0xff5114),
    )
  }
  return m.geometry()
}

function tuft(kind: Crop) {
  let blade = plants.get(kind)
  if (!blade) {
    const geometry = kind === 'wheat' ? wheat() : saffron()
    const position = geometry.getAttribute('position') as THREE.BufferAttribute
    position.setUsage(THREE.DynamicDrawUsage)
    blade = { geometry, position, rest: new Float32Array(position.array) }
    plants.set(kind, blade)
  }
  return blade
}

// A single small dynamic buffer is shared by all near instances of one crop.
export function wind(time: number) {
  const bend = 0.082 + 0.069 * Math.sin(time * 2.47) + 0.027 * Math.sin(time * 4.77)
  for (const { position, rest } of plants.values()) {
    for (let i = 0; i < position.count; i++) {
      const j = i * 3
      position.setX(i, rest[j] + rest[j + 1] ** 2 * bend)
    }
    position.needsUpdate = true
  }
}

export function field(kind: Crop, height: (x: number, z: number) => number, seed: number) {
  const root = new THREE.Group()
  const rand = random(seed),
    isWheat = kind === 'wheat'
  const lod = new THREE.LOD(),
    rows = 34,
    length = 39
  const instances = new THREE.InstancedMesh(tuft(kind).geometry, surface, rows * length)
  const color = new THREE.Color(),
    item = new THREE.Object3D()
  const undergrowth = new Model(),
    distance = new Model()
  const colors = isWheat ? [0xdc9a3a, 0xe9b94e, 0xffcc73] : [0x8449aa, 0x9e58b6, 0xa473bf]
  const h = isWheat ? 0.79 : 0.218
  for (let i = 0; i < rows; i++) {
    const x = ((i + 0.5) / rows - 0.5) * 26 + (rand() - 0.5) * 0.098
    for (let j = 0; j < length; j++) {
      const z = ((j + 0.5) / length - 0.5) * 26
      item.position.set(x + rand() * 0.21 - 0.105, height(x, z) - 0.024, z + rand() * 0.28 - 0.14)
      item.rotation.y = rand() * 1.39 - 0.695
      item.scale.set(1.27, 0.81 + rand() * 0.341, 1.27)
      item.updateMatrix()
      const index = i * length + j
      instances.setMatrixAt(index, item.matrix)
      instances.setColorAt(index, color.setScalar(0.81 + rand() * 0.38))
    }
    // A mottled two-sided ridge under every row keeps a continuous planted
    // silhouette in the map view when the individual stems have been culled.
    for (let j = 0; j < 3; j++) {
      const z = (j / 3 - 0.5) * 26,
        end = z + 26 / 3
      const y = height(x, z) + h,
        t = height(x, end) + h
      distance.panel(
        [x - 0.295, y, z],
        [x - 0.295, t, end],
        [x + 0.295, t, end],
        [x + 0.295, y, z],
        colors[(i + j) % colors.length],
      )
    }
    let prev = -1
    for (let j = 0; j <= 12; j++) {
      const z = (j / 12 - 0.5) * 26,
        y = height(x, z)
      const b = 0.226 + rand() * 0.13
      const tint = colors[Math.floor(rand() * colors.length)]
      const side = isWheat ? 0xb88837 : 0x656127
      const peak = y + h * (0.86 + rand() * 0.31)
      const now = undergrowth.vertex([x - b, y - 0.104, z], side, 0.5)
      undergrowth.vertex([x - b * 0.79, peak * 0.87 + y * 0.13, z], tint, 0.82)
      undergrowth.vertex([x, peak, z], tint, 1.07)
      undergrowth.vertex([x + b * 0.79, peak * 0.88 + y * 0.12, z], tint, 0.91)
      undergrowth.vertex([x + b, y - 0.105, z], side, 0.56)
      if (prev >= 0)
        for (let k = 0; k < 4; k++) {
          undergrowth.quad(prev + k, now + k, now + k + 1, prev + k + 1)
        }
      prev = now
    }
  }
  instances.receiveShadow = true
  instances.name = kind
  instances.computeBoundingSphere()
  lod.addLevel(instances, 0)
  const medium = new THREE.Group(),
    far = new THREE.Group()
  part(medium, 'rows', undergrowth).castShadow = false
  part(far, 'plots', distance).castShadow = false
  lod.addLevel(medium, 39, 0.12)
  lod.addLevel(far, 210, 0.1)
  root.add(lod)
  return root
}
