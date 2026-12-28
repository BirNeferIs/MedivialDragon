import * as T from 'three/webgpu'
import { Model, random, type Point } from './model'

// Fine, alternating branchlets cut through the coarse outline at walking
// distance. An opaque corner is reserved for the woody stems of the same mesh.
function sprayMap() {
  const n = 128,
    data = new Uint8Array(n * n * 4),
    rng = random(9032)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const v = j / n,
        u = i / n - 0.5
      const x = Math.abs(u + 0.032 * Math.sin(9 * v))
      const edge = 0.5 - Math.abs(v - 0.5)
      const shoot = v - 0.32 * x
      const veins = 0.5 + 0.5 * Math.cos(113 * shoot + 1.4 * Math.sin(24 * shoot) + Math.sign(u))
      const bark = i < n / 8 && j < n / 8
      const covered = x < 0.098 - 0.062 * v || (x < edge * (0.5 + 0.61 * veins) && veins + rng() * 0.39 > 0.38)
      const tone = bark ? 255 : 186 + 28 * veins + 41 * rng()
      data.set([tone, tone, tone, bark || covered ? 255 : 0], (j * n + i) * 4)
    }
  const map = new T.DataTexture(data, n, n)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

export const foliage = sprayMap()

// The north wind bends the forks towards +Z. Both LODs use exactly the same
// branch ends, so switching to the coarse crown preserves its silhouette.
export function tamarisk(close: boolean) {
  const m = new Model()
  const shoots: number[] = []
  const stem = random(231),
    leaves = random(812)
  const bark = 0x704c39
  const colours = [0x75804c, 0x717c55, 0x89935e, 0x61673e, 0x958e51, 0x889869]
  const root: Point = [0, -0.23, 0]
  if (close)
    m.tube(
      [root, [0.035, 0.32, 0.024], [0, 0.64, 0.17], [0.14, 0.97, 0.38]],
      [0.122, 0.108, 0.07, 0.025],
      bark,
      5,
    )
  for (let i = 0; i < 8; i++) {
    const a = i * 2.4 + stem() * 0.48
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const long = i < 6
    const r = long ? 0.82 + 0.43 * stem() : 0.16 + 0.37 * stem()
    const y = (long ? 0.67 : 1.37) + stem() * 0.55
    const x = dx * r,
      z = dz * r + y * 0.48
    const elbow: Point = [dx * r * 0.45, 0.1 + y * 0.61, dz * r * 0.62 + y * 0.19]
    const crown: Point = [x, y, z]
    const tone = colours[Math.floor(stem() * colours.length)]
    if (!close) {
      // A fan of overlapping sprays preserves gaps and the swept tips.
      const base = m.vertex(root, bark, 0.34)
      const centre = m.vertex(elbow, tone, 0.44)
      const side = m.vertex([elbow[0] + dz * 0.14, elbow[1], elbow[2] - dx * 0.14], tone, 0.4)
      m.tri(base, centre, side)
      for (let j = 0; j < 4; j++) {
        const u = Math.cos(a + 2.4 * j),
          v = Math.sin(a + 2.4 * j)
        const l = m.vertex([x + u * 0.29 - v * 0.37, y + 0.13, z + v * 0.29 + u * 0.37 + 0.14], tone, 0.79)
        const r = m.vertex([x + u * 0.29 + v * 0.37, y + 0.13, z + v * 0.29 - u * 0.37 + 0.14], tone, 0.64)
        const tip = m.vertex([x + u * 0.71, y + 0.52 + 0.12 * j, z + v * 0.71 + 0.34], tone, 1.29)
        m.tri(centre, l, r)
        m.tri(r, l, tip)
      }
      continue
    }
    m.tube([[0.025, 0.23 + 0.18 * (i % 2), 0.057], elbow, crown], [0.075, 0.054, 0.011], bark, 4)
    for (let j = 0; j < 6; j++) {
      const b = a + j * 2.4
      const spray: Point = [x + 0.42 * Math.cos(b), y + 0.02 + leaves() * 0.34, z + 0.42 * Math.sin(b) + 0.12]
      m.tube([j % 3 ? crown : elbow, spray], [0.024, 0.005], bark, 3)
      for (let k = 0; k < 7; k++) {
        const angle = b + k * 2.4
        const u = Math.cos(angle),
          v = Math.sin(angle)
        const reach = 0.1 + leaves() * 0.51
        const h = 0.61 + leaves() * 0.25 - reach * 0.78
        const w = 0.089 + leaves() * 0.103
        const mx = spray[0] + u * reach * 0.47,
          mz = spray[2] + v * reach * 0.47 + 0.103
        const tint = leaves() < 0.58 ? tone : colours[Math.floor(leaves() * colours.length)]
        const start = m.vertex(k % 4 ? spray : crown, tint, 0.38)
        shoots.push(start)
        const l = m.vertex([mx - v * w, spray[1] + h * 0.54, mz + u * w], tint, 0.91)
        const r = m.vertex([mx + v * w, spray[1] + h * 0.58, mz - u * w], tint, 0.74)
        const tip = m.vertex(
          [spray[0] + u * reach, spray[1] + h, spray[2] + v * reach + 0.26],
          leaves() < 0.062 ? 0xe2a79a : tint,
          1.51,
        )
        m.tri(start, l, r)
        m.tri(r, l, tip)
      }
    }
  }
  const g = m.geometry()
  if (close) {
    const uv = g.attributes.uv
    uv.array.fill(0)
    for (const i of shoots) {
      uv.setXY(i, 0.5, 0)
      uv.setXY(i + 1, 0, 0.5)
      uv.setXY(i + 2, 1, 0.5)
      uv.setXY(i + 3, 0.5, 1)
    }
  }
  return g
}

export function bunchgrass(close: boolean) {
  const m = new Model(),
    rng = random(1932)
  for (let i = 0; i < (close ? 27 : 8); i++) {
    const a = i * 2.4
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const reach = 0.27 + rng() * 0.41
    const y = 1.04 - 0.87 * reach + rng() * 0.16
    const w = close ? 0.023 + rng() * 0.035 : 0.122
    const tint = rng() < 0.49 ? 0xb59a4e : 0x8f873f
    const root = m.vertex([dx * 0.11, -0.144, dz * 0.11], 0x715137, 0.37)
    const left = m.vertex([dx * reach * 0.47 - dz * w, y * 0.72, dz * reach * 0.47 + dx * w + 0.06], tint)
    const right = m.vertex([dx * reach * 0.47 + dz * w, y * 0.72, dz * reach * 0.47 - dx * w + 0.06], tint)
    const tip = m.vertex([dx * reach, y, dz * reach + 0.23], 0xe4c179)
    m.tri(root, left, right)
    m.tri(right, left, tip)
    if (close && i % 4 === 0) {
      m.tri(
        left,
        m.vertex([dx * reach * 0.54, y + 0.19 + rng() * 0.27, dz * reach * 0.54 + 0.23], 0xd8b677),
        right,
      )
    }
  }
  return m.geometry()
}
