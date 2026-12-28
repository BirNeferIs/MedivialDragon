import * as T from 'three/webgpu'
import { clamp, random, smooth } from './land'

const side = 512

// A seamless bank of noise, finer turbulence and sparse star magnitudes.
// Wrap each octave at its lattice boundary, before interpolation.
export function skyField() {
  const rng = random(2903)
  const lattice = Float32Array.from({ length: 256 ** 2 }, () => rng() * 2 - 1)
  const data = new Uint8Array(side * side * 4)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      let sum = 0,
        weight = 1,
        fine = 0
      for (let n = 8; n <= 256; n *= 2) {
        const tx = (n * x) / side,
          ty = (n * y) / side
        const a = Math.floor(tx),
          b = Math.floor(ty)
        const u = smooth(0, 1, tx - a),
          v = smooth(0, 1, ty - b)
        const next = (a + 1) & (n - 1)
        const row = b << 8,
          below = ((b + 1) & (n - 1)) << 8
        const val =
          (lattice[row + a] * (1 - u) + lattice[row + next] * u) * (1 - v) +
          (lattice[below + a] * (1 - u) + lattice[below + next] * u) * v
        sum += val * weight
        if (n >= 32) fine += val * weight
        weight *= 0.59
      }
      const i = 4 * (x + y * side)
      data[i] = 255 * clamp(0.5 + sum * 0.31)
      data[i + 1] = 255 * clamp(0.5 + fine * 0.96)
      data[i + 2] = rng() > 0.9973 ? 255 * rng() ** 2 : 0
      data[i + 3] = 255
    }
  }
  const texture = new T.DataTexture(data, side, side)
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.needsUpdate = true
  return texture
}

// Intersection with a cloud shell one unit above a globe of radius 36.
// The same projection is evaluated in the animated sky shader.
export const radius = 36
export const scaleX = 0.125,
  scaleZ = 0.182

// Linear half-float radiance for Three's GGX prefilter. The horizon faces -Z.
// Bake only the broad aureole. The shadowed key supplies the moving solar
// highlight, so the panoramic reflection can't leave a second sun on the sea.
export function skyPanorama(field: T.DataTexture) {
  const width = 512,
    height = width / 2
  const pixels = new Uint16Array(4 * width * height)
  const density = field.image.data!
  const half = T.DataUtils.toHalfFloat
  const texel = (s: number) => Math.floor(s * side) & (side - 1)
  for (let row = 0; row < height; row++) {
    const latitude = ((row + 0.5) / height - 0.5) * Math.PI
    const y = Math.sin(latitude),
      ring = Math.cos(latitude)
    const sky = smooth(-0.09, 0.035, y)
    const blue = smooth(0, 0.56, y) ** 0.45
    const path = Math.sqrt((y * radius) ** 2 + 2 * radius + 1) - y * radius
    for (let col = 0; col < width; col++) {
      const longitude = ((col + 0.5) / width - 0.5) * Math.PI * 2
      const x = ring * Math.cos(longitude),
        z = ring * Math.sin(longitude)
      const i = 4 * (texel(x * path * scaleX) + side * texel(z * path * scaleZ))
      const clouds = smooth(0.5, 0.82, density[i] / 255) * smooth(0.024, 0.17, y)
      const beam = Math.max(0, 0.19 * y - 0.9817 * z)
      const rim = (0.37 * beam ** 9 + 1.9 * beam ** 86) * (1 - clouds * 0.48)
      const p = 4 * (col + row * width)
      pixels[p] = half(0.11 + sky * (0.27 - 0.33 * blue + 0.26 * clouds + rim))
      pixels[p + 1] = half(0.09 + sky * (0.39 - 0.31 * blue + 0.24 * clouds + 0.64 * rim))
      pixels[p + 2] = half(0.08 + sky * (0.57 - 0.21 * blue + 0.21 * clouds + 0.34 * rim))
      pixels[p + 3] = half(1)
    }
  }
  const map = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.HalfFloatType)
  map.name = 'Xəzər · səma'
  map.mapping = T.EquirectangularReflectionMapping
  map.colorSpace = T.LinearSRGBColorSpace
  map.magFilter = map.minFilter = T.LinearFilter
  map.wrapS = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

// Match dayAt() and the N-key half-cycle. Ease towards the horizon for
// longer gold and blue hours. The key follows moonlight through the night.
export function solarArc(solarTime: number) {
  const phase = ((solarTime - 46) * Math.PI * 2) / 330
  const high = Math.abs(Math.cos(phase))
  return {
    azimuth: -0.25 - 0.442 * Math.sin(phase),
    elevation: 0.029 + 0.52 * high ** 3.5,
    gold: 1 - smooth(0.53, 0.94, high),
    twilight: 1 - smooth(0.05, 0.52, high),
  }
}
