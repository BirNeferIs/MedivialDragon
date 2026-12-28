import * as T from 'three/webgpu'
import { clamp, random, smooth } from '../land'

// Periodic velocity potential, fuel and fine detail share one 1 MiB upload.
// The two transverse velocities are (dψ/dy, -dψ/dx). Centered differences
// commute on the torus, so the sampled flow is divergence free before packing.
function flowField() {
  const n = 64
  const rng = random(76183)
  const fuel = new Float32Array(n ** 3)
  const eddies = new Float32Array(n ** 3)
  const detail = new Float32Array(n ** 3)
  const lattice = new Float32Array(32 ** 3)
  function octave(period: number, amplitude: number) {
    for (let i = 0; i < period ** 3; i++) lattice[i] = rng() * 2 - 1
    const m = period - 1,
      f = period / n
    for (let z = 0; z < n; z++) {
      const k = Math.floor(z * f),
        w = smooth(0, 1, z * f - k)
      const bottom = k * period * period,
        top = ((k + 1) & m) * period * period
      for (let y = 0; y < n; y++) {
        const j = Math.floor(y * f),
          v = smooth(0, 1, y * f - j)
        const a = bottom + j * period,
          b = bottom + ((j + 1) & m) * period
        const c = top + j * period,
          d = top + ((j + 1) & m) * period
        for (let x = 0; x < n; x++) {
          const i = Math.floor(x * f),
            next = (i + 1) & m,
            u = smooth(0, 1, x * f - i)
          const low =
            (lattice[a + i] * (1 - u) + lattice[a + next] * u) * (1 - v) +
            (lattice[b + i] * (1 - u) + lattice[b + next] * u) * v
          const high =
            (lattice[c + i] * (1 - u) + lattice[c + next] * u) * (1 - v) +
            (lattice[d + i] * (1 - u) + lattice[d + next] * u) * v
          const index = x + n * (y + n * z)
          const value = (low * (1 - w) + high * w) * amplitude
          fuel[index] += value
          if (period < 16) eddies[index] += value
          else detail[index] += value
        }
      }
    }
  }
  octave(4, 0.57)
  octave(8, 0.32)
  octave(16, 0.17)
  octave(32, 0.09)
  const data = new Uint8Array(n ** 3 * 4)
  const index = (x: number, y: number, z: number) => (x & (n - 1)) + n * ((y & (n - 1)) + n * z)
  const pack = (value: number) => Math.round(255 * clamp(0.5 + value))
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = index(x, y, z)
        data[i * 4] = pack((eddies[index(x, y + 1, z)] - eddies[index(x, y - 1, z)]) * 2.65)
        data[i * 4 + 1] = pack((eddies[index(x - 1, y, z)] - eddies[index(x + 1, y, z)]) * 2.65)
        data[i * 4 + 2] = pack(fuel[i] * 0.76)
        data[i * 4 + 3] = pack(detail[i] * 2.12)
      }
  const tex = new T.Data3DTexture(data, n, n, n)
  tex.name = 'Breath • curl / fuel'
  tex.minFilter = tex.magFilter = T.LinearFilter
  tex.wrapS = tex.wrapT = tex.wrapR = T.RepeatWrapping
  tex.needsUpdate = true
  return tex
}

let field: T.Data3DTexture | undefined
export function curlField() {
  return (field ??= flowField())
}

export const lightCount = [1, 2, 3, 4, 5]
export const plumeCount = [1, 2, 3, 4, 6]
export const marchSamples = [14, 19, 25, 33, 42]
export const sparkCount = [44, 67, 94, 135, 181]

export function jetSpan(distance: number, power: boolean) {
  return Math.min(9.5, distance * 0.066) * (power ? 1.35 : 1)
}

export function jetRadius(span: number, progress: number) {
  return 0.42 + span * clamp(progress) ** 0.76
}

export function pulse(t: number, phase: number) {
  return (
    1 +
    0.118 * Math.sin(16.1 * t + phase) +
    0.063 * Math.sin(29.5 * t - phase * 1.7) +
    0.047 * Math.sin(6.2 * t - 0.3 * phase)
  )
}
