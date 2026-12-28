import * as T from 'three/webgpu'
import { texture, vec2 } from 'three/tsl'
import { clamp, random } from '../land'

// Bake a band of short wind waves once. Each wave crosses the tile an integer
// number of times, so both its height and its derivatives repeat seamlessly.
// RG hold signed gradients, B height, A squared slope for specular filtering.
export function rippleMap() {
  const n = 256
  const pixels = new Uint8Array(n * n * 4)
  const field = new Float32Array(n * n * 3)
  const sine = Float32Array.from({ length: n }, (_, i) => Math.sin((i * 2 * Math.PI) / n))
  const rng = random(347)
  for (let j = 0; j < 72; j++) {
    const frequency = 8 * 8 ** (j / 72)
    const direction = (rng() + rng() - 1) * 1.19
    const kx = Math.round(frequency * Math.sin(direction))
    const kz = Math.round(frequency * Math.cos(direction))
    const phase = Math.floor(rng() * n)
    const amplitude = (0.72 + rng() * 0.56) / frequency
    for (let z = 0, i = 0; z < n; z++) {
      let p = phase + z * kz
      for (let x = 0; x < n; x++, p += kx) {
        const gradient = amplitude * sine[(p + n / 4) & (n - 1)]
        field[i++] += gradient * kx
        field[i++] += gradient * kz
        field[i++] += amplitude * sine[p & (n - 1)]
      }
    }
  }
  for (let i = 0, p = 0; i < field.length; ) {
    const dx = field[i++] / 24
    const dz = field[i++] / 24
    const height = field[i++] / 1.45
    pixels[p++] = Math.round(clamp(dx * 0.5 + 0.5) * 255)
    pixels[p++] = Math.round(clamp(dz * 0.5 + 0.5) * 255)
    pixels[p++] = Math.round(clamp(height * 0.5 + 0.5) * 255)
    pixels[p++] = Math.round(clamp(dx * dx + dz * dz) * 255)
  }
  const map = new T.DataTexture(pixels, n, n)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 2
  map.needsUpdate = true
  return map
}

export function ripples(xz: T.Node<'vec2'>, time: T.Node<'float'>) {
  const map = rippleMap()
  const broad = texture(map, xz.sub(time.mul(vec2(0.31, 1.93))).div(36))
  // Rotate the smaller cross-sea into the wind, then return its slopes to
  // world space with the inverse rotation before adding them to the swell.
  const across = vec2(0.8, 0.6)
  const along = vec2(-0.6, 0.8)
  const uv = vec2(xz.dot(across), xz.dot(along))
  const fine = texture(map, uv.sub(time.mul(vec2(0, 0.94))).div(10.7))
  const a = broad.rg.mul(2).sub(1)
  const b = fine.rg.mul(2).sub(1)
  const cross = across.mul(b.x).add(along.mul(b.y))
  const slope = a.mul(0.48).add(cross.mul(0.32))
  const height = broad.b.mul(0.31).add(fine.b.mul(0.17)).sub(0.24)
  // Unresolved waves should broaden the sun streak as the mip level rises.
  // Estimate their variance as E[gradient²] - E[gradient]².
  const variance = broad.a
    .sub(a.dot(a))
    .add(fine.a.sub(b.dot(b)).mul(0.44))
    .max(0)
  return { slope, height, variance }
}
