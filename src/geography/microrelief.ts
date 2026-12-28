import * as T from 'three/webgpu'
import { clamp, noise, random, smooth } from '../land'

export const grainWidth = 24 // matches grainUV in grain.ts
export const bedWidth = 15.7

function tile(pixels: Uint8Array, n: number) {
  const tex = new T.DataTexture(pixels, n, n)
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

// Signed slopes (rise/run) can be averaged by ordinary linear mip filtering.
// Differentiate through both wrapped edges. Heights and tile widths are metres.
function slopes(heights: Float32Array, width: number, pixels: Uint8Array, channel: number) {
  const n = Math.sqrt(heights.length)
  const scale = (127.5 * n) / (2 * width)
  for (let y = 0; y < n; y++) {
    const prev = ((y + n - 1) % n) * n
    const next = ((y + 1) % n) * n
    for (let x = 0; x < n; x++) {
      const k = 4 * (y * n + x) + channel
      const dx = heights[y * n + ((x + 1) % n)] - heights[y * n + ((x + n - 1) % n)]
      const dy = heights[next + x] - heights[prev + x]
      pixels[k] = clamp(Math.round(127.5 + scale * dx), 0, 255)
      pixels[k + 1] = clamp(Math.round(127.5 + scale * dy), 0, 255)
    }
  }
}

// Separate the centimetre-high wind ripples (RG) and crust lips (BA).
// Subtract most of the mineral pigment shared with G before differentiation.
// Keep the source intact as the water material reads this same texture.
export function grainSlopes(grain: T.DataTexture) {
  const { width: n, data } = grain.image
  if (!data) throw new Error('Missing grain pixels')
  const pixels = new Uint8Array(n * n * 4)
  const heights = new Float32Array(n * n)
  for (const channel of [0, 2]) {
    const grit = channel === 0 ? 0.244 : 0.27
    const scale = (channel === 0 ? 0.41 : 0.205) / 255
    for (let i = 0; i < heights.length; i++)
      heights[i] = (data[i * 4 + channel] - grit * data[i * 4 + 1]) * scale
    slopes(heights, grainWidth, pixels, channel)
  }
  return tile(pixels, n)
}

function cell(u: number, v: number, k: number) {
  u -= Math.floor(u)
  v -= Math.floor(v)
  const x = (u + 7) * k,
    z = (v + 19) * k
  return (
    ((1 - u) * noise(x, z) + u * noise(x - k, z)) * (1 - v) +
    ((1 - u) * noise(x, z - k) + u * noise(x - k, z - k)) * v
  )
}

let beds: T.DataTexture | undefined

// R limestone tint, GB local slope, A weathering in joints and solution pits.
export function limestoneMap() {
  if (beds) return beds
  const n = 512
  const pixels = new Uint8Array(n * n * 4)
  const heights = new Float32Array(n * n)
  const rand = random(87652)
  const layers = [0, 15, 74, 108, 130, 208, 221, 264, 282, 334, 399, 422, 463, n]
  const tint = layers.map(() => rand() - 0.5)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n
      const fold = cell(u, v, 4)
      const chalk = cell(u, v, 12)
      const fracture = cell(u + 0.013 * fold, v + 0.01 * chalk, 19)
      const grain = cell(u, v, 53)
      const grit = cell(u, v, 113)
      const dust = rand() - 0.5
      // Bed boundaries meander together. Joints cut across beds and
      // disappear in denser patches, instead of forming a regular grid.
      const h = (j + n + 16 * fold + 4.5 * chalk + 1.78 * grain + 0.81 * grit) % n
      let row = 0
      while (h >= layers[row + 1]) row++
      const edge = Math.min(h - layers[row], layers[row + 1] - h)
      const seam = smooth(4.4 + 2.5 * grain, 0, edge) * smooth(-0.5, 0.52, chalk + 0.36 * grit)
      const joint =
        smooth(0.084, 0, Math.abs(fracture + 0.12 * grain + 0.044 * grit)) *
        smooth(-0.32, 0.36, 0.55 * fold - chalk + 0.62 * grain + 0.18 * grit)
      const pit = smooth(0.29, 0.72, grit + 0.47 * dust - 0.18 * chalk)
      const cavity = clamp(seam + joint + 0.78 * pit)
      const mineral = 0.055 * fold + 0.091 * chalk + 0.085 * grain + 0.071 * grit + 0.115 * dust
      const k = j * n + i
      heights[k] =
        0.095 * fold +
        0.044 * chalk +
        0.024 * grain +
        0.012 * grit +
        0.008 * dust -
        0.032 * seam -
        0.025 * joint -
        0.018 * pit
      pixels[k * 4] = Math.round(255 * clamp(0.859 + 0.094 * tint[row] + mineral - 0.4 * cavity))
      pixels[k * 4 + 3] = Math.round(255 * cavity)
    }
  }
  slopes(heights, bedWidth, pixels, 1)
  beds = tile(pixels, n)
  return beds
}
