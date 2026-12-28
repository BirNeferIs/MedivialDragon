import * as THREE from 'three/webgpu'
import { Surface } from './sculpt'
import { ScatteringMaterial } from './scattering'

const size = 512
const clamp = (value: number) => Math.max(0, Math.min(1, value))

function texture(pixels: Uint8Array, tile = true) {
  const map = new THREE.DataTexture(pixels, size, size)
  if (tile) map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

function meander() {
  let seed = 5336
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const field = new Float32Array(size * size)
  for (let spacing = 128, strength = 0.5; spacing; spacing >>= 1, strength *= 0.68) {
    const n = size / spacing
    const grid = Float32Array.from({ length: n * n }, () => random() - 0.5)
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / spacing),
        next = (row + 1) % n
      const v = y / spacing - row
      for (let x = 0; x < size; x++) {
        const col = Math.floor(x / spacing),
          right = (col + 1) % n
        const u = x / spacing - col
        field[y * size + x] +=
          strength *
          ((1 - v) * ((1 - u) * grid[row * n + col] + u * grid[row * n + right]) +
            v * ((1 - u) * grid[next * n + col] + u * grid[next * n + right]))
      }
    }
  }
  return { field, random }
}

// A height channel supplies tangent normals. Colour, roughness and glowing seams
// are emitted from the same coordinates, so the fissures stay in register.
function paint(
  field: Float32Array,
  tile: boolean,
  pixel: (u: number, v: number, n: number, i: number) => [number, number, number, number?],
) {
  const diffuse = new Uint8Array(size * size * 4),
    light = new Uint8Array(diffuse.length)
  const normal = new Uint8Array(diffuse.length),
    height = new Float32Array(field.length)
  for (let i = 0; i < field.length; i++) {
    const [value, glow, relief, thin = 1] = pixel((i % size) / size, Math.floor(i / size) / size, field[i], i)
    const k = i * 4
    diffuse[k] = diffuse[k + 1] = diffuse[k + 2] = 255 * clamp(value)
    light[k] = light[k + 1] = light[k + 2] = 255 * clamp(glow)
    diffuse[k + 3] = normal[k + 3] = 255
    light[k + 3] = 255 * clamp(thin)
    height[i] = relief
  }
  for (let i = 0; i < height.length; i++) {
    const k = i * 4,
      n = field.length
    const dx = (height[(i + 1) % n] - height[(i + n - 1) % n]) * 2
    const dy = (height[(i + size) % n] - height[(i + n - size) % n]) * 2
    const d = 127 / Math.hypot(1, dx, dy)
    normal[k] = 128 - dx * d
    normal[k + 1] = 128 - dy * d
    normal[k + 2] = 128 + d
  }
  return { map: texture(diffuse, tile), normalMap: texture(normal, tile), emissiveMap: texture(light, tile) }
}

function scaleMaps(field: Float32Array, random: () => number) {
  return paint(field, true, (u, v, n, i) => {
    const grain = (random() - 0.5) * 0.063
    const m = field[(i + 27017) % field.length]
    const x = u * 9 + m * 0.54,
      y = v * 10 + n * 0.64
    const a = Math.abs(x - Math.round(x))
    const f = y - Math.floor(y)
    const wedge = Math.abs(f - 0.5) + 0.46 * a + 1.08 * a ** 2
    const gap = Math.abs(wedge - 0.5)
    const radius = wedge < 0.5 ? a : 0.5 - a
    const crest = Math.max(0, 1 - radius * 10)
    const bevel = clamp((gap - 0.012) * 12)
    const greyscale =
      (0.26 + 0.24 * Math.sin(Math.PI * gap * 2) + 0.25 * crest + n * 0.65) * (0.18 + 0.82 * bevel)
    const vein = clamp(1 - gap * 19) ** 1.5 * clamp(0.23 + n * 2.5)
    return [greyscale + grain, vein, 0.31 * bevel + 0.203 * crest - radius * 0.4 + 0.69 * n + grain]
  })
}

function mineralMaps(field: Float32Array, random: () => number) {
  return paint(field, true, (_, v, n, i) => {
    const m = field[(i + 36057) % field.length]
    const grain = (random() - 0.5) * 0.071
    const vein = clamp(1 - Math.abs(n + m * 0.54 + 0.045) * 77) ** 1.89
    const rain = Math.cos(184.5 * v + n * 21) * 0.026 + 0.07 * Math.cos(n * 39.8 + m * 17)
    const streak = 0.13 + rain + 0.52 * m + 0.65 * n
    return [0.31 + streak + grain, vein * clamp(m * 3.1 + 0.28), 0.76 * streak + grain - vein * 0.19]
  })
}

function wingMaps(field: Float32Array, random: () => number) {
  const network = new Float32Array(size ** 2)
  const vessels = new Float32Array(network.length)
  // The branching network is baked into a shared panel, never repainted in flight.
  function vein(x: number, y: number, dx: number, dy: number, count: number, width: number) {
    for (let k = 0; k < count; k++) {
      x += dx + (random() - 0.5) * 1.2
      y += dy + (random() - 0.5) * 1.2
      if (x <= 2 || y <= 2 || x >= size - 2 || y >= size - 2) break
      const i = Math.floor(y) * size + Math.floor(x)
      network[i] = Math.max(network[i], width * (1 - (0.75 * k) / count))
      network[i + 1] = Math.max(network[i + 1], network[i] * 0.45)
      network[i - size] = Math.max(network[i - size], network[i] * 0.5)
      // Broad walls taper around each emissive filament, so the network
      // stays legible when sunlight fills the surrounding membrane.
      const radius = 0.65 + 3.2 * network[i]
      if (x > 4 && y > 4 && x < size - 4 && y < size - 4) {
        const reach = Math.floor(radius)
        for (let row = -reach; row <= reach; row++) {
          for (let col = -reach; col <= reach; col++) {
            const p = i + row * size + col
            const wall = network[i] * (1 - (row * row + col * col) / (radius * radius))
            vessels[p] = Math.max(vessels[p], wall)
          }
        }
      }
      if (width > 0.32 && k > 10 && random() < 0.052) {
        vein(
          x,
          y,
          0.5 * dx + random() - 0.5,
          0.55 * dy + random() - 0.5,
          Math.ceil(count * random() * 0.5),
          width * 0.48,
        )
      }
    }
  }
  for (let k = 0; k < 50; k++) {
    const right = random() > 0.5
    vein(
      right ? size - 3 : 3,
      10 + random() * 440,
      (right ? -1 : 1) * (0.23 + random() * 0.5),
      0.55,
      110 + random() * 250,
      random() * 0.7 + 0.32,
    )
  }
  return paint(field, false, (u, v, n, i) => {
    const edge = Math.min(u, 1 - u, v * 0.65, (1 - v) * 2.21)
    const t = clamp(edge * 5)
    const grain = Math.sin((u + 0.046 * n) * 151 + v * 3.2) * 0.026 + (random() - 0.5) * 0.072
    const vein = network[i]
    const base = 0.3 + n * 0.93 + v * 0.37 + grain
    const seam =
      clamp(1 - Math.abs(n - 0.18 + grain * 0.44) * 22) * clamp(0.57 + field[(i + 53215) % field.length] * 2)
    const glow = (0.021 + 0.086 * t + clamp(n * 1.83 + grain) + 0.94 * vein + 0.7 * seam) * (0.23 + 0.77 * t)
    // Dense veins, finger seams and the root transmit less than stretched skin.
    const thin = t * (0.38 + v * 0.68 + n * 0.95 + grain) * clamp(1 - 1.68 * vessels[i])
    return [
      base * (0.16 + t * 0.84) - vein * 0.48,
      glow,
      0.42 * vein + 0.05 * t + n * 0.78 + grain * 0.73,
      thin,
    ]
  })
}

const pbr = (options: THREE.MeshStandardMaterialParameters) =>
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.22, ...options })

export function makeSkin() {
  const { field, random } = meander()
  const skin = pbr({ ...scaleMaps(field, random), metalness: 0.32, roughness: 0.48 })
  const mineral = mineralMaps(field, random)
  const web = new ScatteringMaterial('wing', {
    ...wingMaps(field, random),
    roughness: 0.61,
    metalness: 0.07,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.94,
    depthWrite: true,
  })
  const materials = {
    skin,
    web,
    plate: pbr({ ...mineral, metalness: 0.39, roughness: 0.45 }),
    claw: pbr({ ...mineral, metalness: 0.22, roughness: 0.47 }),
    light: pbr({ metalness: 0.1, roughness: 0.33 }),
    eye: pbr({ roughness: 0.22 }),
    horn: pbr({
      ...mineral,
      color: 0xbc8651,
      emissive: 0xb73003,
      emissiveIntensity: 0.52,
      metalness: 0.38,
      roughness: 0.47,
    }),
    crystal: new ScatteringMaterial('crystal', {
      ...mineral,
      color: 0xa9e5ff,
      emissive: 0x77c8ff,
      emissiveIntensity: 0.42,
      metalness: 0.21,
      roughness: 0.16,
      flatShading: true,
    }),
    black: pbr({ color: 0x131016, metalness: 0.22, roughness: 0.43 }),
    tooth: pbr({ color: 0xe4ceaa, metalness: 0.05, roughness: 0.36 }),
  }
  function select(ice: boolean) {
    skin.color.setHex(ice ? 0x618eb5 : 0x574c50)
    skin.emissive.setHex(ice ? 0x77dfff : 0xff5a0c)
    skin.emissiveIntensity = ice ? 1.25 : 1.57
    web.color.setHex(ice ? 0x6ab6dc : 0x873529)
    web.emissive.setHex(ice ? 0x3db5e7 : 0xfc490c)
    web.emissiveIntensity = ice ? 0.84 : 0.98
    web.opacity = ice ? 0.88 : 0.96
    materials.plate.color.setHex(ice ? 0x8abee6 : 0x785446)
    materials.plate.emissive.setHex(ice ? 0x97ddff : 0xff510d)
    materials.plate.emissiveIntensity = ice ? 0.71 : 0.78
    materials.claw.color.setHex(ice ? 0xe6fbff : 0xd3b28c)
    materials.light.color.setHex(ice ? 0x8cdef3 : 0xff6616)
    materials.light.emissive.setHex(ice ? 0x43d9ff : 0xff4004)
    materials.eye.color.setHex(ice ? 0x96eeff : 0xffb44b)
    materials.eye.emissive.setHex(ice ? 0x70eaff : 0xff7a15)
    materials.eye.emissiveIntensity = 3
  }
  select(false)
  return { materials, select }
}

export type SkinSurfaces = Record<keyof ReturnType<typeof makeSkin>['materials'], Surface>
export function sculptBatches(materials: ReturnType<typeof makeSkin>['materials']): SkinSurfaces {
  return Object.fromEntries(Object.keys(materials).map(key => [key, new Surface()])) as SkinSurfaces
}
