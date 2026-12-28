import * as T from 'three/webgpu'
import { clamp, noise, random, smooth } from '../land'

// A periodic lattice lets a ripple fork or change direction across a tile edge.
// Use a power of two for the number of cells on each axis.
function lattice(size: number, rand: () => number) {
  const grid = Float32Array.from({ length: size * size }, rand)
  const mask = size - 1
  return (u: number, v: number) => {
    const x = u * size,
      z = v * size
    const i = Math.floor(x),
      j = Math.floor(z)
    const a = (j & mask) * size,
      b = ((j + 1) & mask) * size
    const l = i & mask,
      r = (i + 1) & mask
    const tx = smooth(0, 1, x - i),
      tz = smooth(0, 1, z - j)
    return (
      (grid[a + l] * (1 - tx) + grid[a + r] * tx) * (1 - tz) + (grid[b + l] * (1 - tx) + grid[b + r] * tx) * tz
    )
  }
}

// Raised lips along the borders of dried brine cells. The two nearest
// nuclei swap order on the boundary, even across the texture's wrap.
function saltCells(rand: () => number) {
  const cells = 16
  const x = Float32Array.from({ length: cells ** 2 }, rand)
  const z = Float32Array.from({ length: cells ** 2 }, rand)
  return (u: number, v: number) => {
    const a = u * cells,
      b = v * cells
    const row = Math.floor(b),
      col = Math.floor(a)
    let near = Infinity,
      second = Infinity
    for (let j = row - 1; j <= row + 1; j++) {
      for (let i = col - 1; i <= col + 1; i++) {
        const k = (j & (cells - 1)) * cells + (i & (cells - 1))
        const dx = i + 0.12 + 0.76 * x[k] - a
        const dz = j + 0.12 + 0.76 * z[k] - b
        const d = dx * dx + dz * dz
        if (d < near) {
          second = near
          near = d
        } else second = Math.min(second, d)
      }
    }
    return smooth(0.19, 0, Math.sqrt(second) - Math.sqrt(near))
  }
}

// Linear data. R doubles as Caspian foam noise, centred on 0.829.
// G holds mineral grit, B polygonal salt crust, A broad water colour.
export function grainMap() {
  const n = 512
  const grain = new Uint8Array(n * n * 4)
  const rng = random(537)
  const curl = lattice(4, rng),
    drift = lattice(8, rng),
    sand = lattice(32, rng),
    grit = lattice(128, rng)
  const salt = saltCells(rng)
  const shelf = lattice(16, random(2973))
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n
      const bend = curl(u, v) - 0.5
      const sweep = drift(u, v) - 0.5
      const dust = sand(u, v) - 0.5
      const grainlet = grit(u, v) - 0.5
      const grains = rng() - 0.5
      // Across the north wind, with a broad windward face and a short slip
      // face. Interference makes ridges taper off and branch into neighbours.
      const phase = 2 * Math.PI * (v * 24 + 1.32 * bend + 0.49 * sweep + 0.059 * dust)
      const cross = 2 * Math.PI * (v * 31 + u * 3 + 1.15 * bend - 0.72 * sweep)
      const w = smooth(-0.34, 0.42, sweep + 0.32 * dust)
      const ridge = Math.sin(phase) - 0.32 * Math.sin(2 * phase)
      const ripple = ridge * (1 - 0.86 * w) + Math.sin(cross) * w
      const mineral = 0.38 * dust + 0.59 * grainlet + 0.61 * grains
      const lip = salt(u + dust * 0.008, v + grainlet * 0.004)
      const k = (x + y * n) * 4
      grain[k] = clamp(Math.round(211.15 + 14.2 * ripple + 49 * mineral), 0, 255)
      grain[k + 1] = clamp(Math.round(131 + 171 * mineral), 0, 255)
      grain[k + 2] = clamp(Math.round(199 + 44 * lip + 58 * mineral), 0, 255)
      // The atlas sees entire kilometres of water. Sample broad, irregular
      // swirls here instead of enlarging the directional beach ripples.
      const swirl = shelf(u + 0.073 * bend, v + 0.076 * sweep) - 0.5
      grain[k + 3] = clamp(Math.round(211 + 43 * swirl + 33 * dust + 24 * grainlet), 0, 255)
    }
  }
  const map = new T.DataTexture(grain, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

// Bend the grain in metres at each vertex, independent of the chunk origin.
// Shared by the playable landscape and mainland, including the common edge.
export function grainUV(x: number, z: number, uv: number[]) {
  const dx = 7.5 * noise(x * 0.012, z * 0.013) + 2.1 * noise(x * 0.034, z * 0.025)
  const dz = 3.9 * noise(x * 0.011 + 31, z * 0.012) + 1.25 * noise(x * 0.042, z * 0.038)
  uv.push((x + dx) / 24, (z + dz) / 24)
}
