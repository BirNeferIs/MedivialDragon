import { Data3DTexture, LinearFilter } from 'three/webgpu'
import { smooth } from './land'

export const gradeSize = 17
// Encode unity exactly. The remaining headroom is for shadow detail and tints.
export const gainUnit = 128

// The bloom shoulder bounds linear light below 4. A square-root index spends
// more of the cube on dark scales, torch smoke and moonlit masonry.
const linear = (i: number) => 4 * (i / (gradeSize - 1)) ** 2

function palettes(r: number, g: number, b: number) {
  const peak = Math.max(r, g, b)
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const saturation = (peak - Math.min(r, g, b)) / (peak + 0.025)
  // Let bright reflections approach white and keep pigments and breath
  // colours distinct. Broadly neutral stone and sand take most of the tint.
  const tint = (1 - smooth(0.9, 3.4, y)) * (1 - smooth(0.36, 0.92, saturation))
  const light = smooth(0.085, 0.38, y)
  const sun = tint * light
  const shade = tint * (1 - light)
  const toe = 1 - smooth(0.008, 0.09, y)
  const deep = 1 - smooth(0.001, 0.026, y)
  const base = 1 + 0.17 * toe - 0.052 * shade + 0.12 * deep
  const day = [base + 0.036 * sun - 0.038 * shade, base + 0.021 * sun, base + 0.048 * shade]
  const sunset = [
    base + 0.185 * sun - 0.106 * shade,
    base + 0.089 * sun - 0.024 * shade,
    base - 0.236 * sun + 0.204 * shade,
  ]
  const night = [
    base - 0.135 * tint + 0.095 * toe + 0.28 * deep,
    base - 0.015 * tint + 0.14 * toe + 0.28 * deep,
    base + 0.41 * tint + 0.12 * toe + 0.18 * deep,
  ]
  const frost = [base - 0.18 * tint, base + 0.086 * tint, base + 0.265 * tint + 0.071 * shade]

  // ACES can still clip a single saturated channel after the common HDR
  // shoulder. Ease red flames and deep blue sparks earlier than white light.
  for (const gain of [day, sunset, night, frost]) {
    const green = g * gain[1]
    const blue = b * gain[2]
    const redLimit = 0.72 + (1.85 * green) / (1 + 0.21 * green) + (0.14 * blue) / (1 + blue)
    const redExcess = Math.max(0, r * gain[0] - redLimit)
    const blueExcess = Math.max(0, blue - 2.32 - 4 * green)
    if (redExcess) gain[0] -= (0.85 * redExcess ** 2) / (r * (redExcess + 0.14))
    if (blueExcess) gain[2] -= blueExcess ** 2 / (b * (blueExcess + 0.68))
  }
  return [day, sunset, night, frost]
}

/** Pack daylight RGB in the three alpha channels. All four grades share
 * three trilinear samples and never need rebuilding during a solar cycle. */
export function gradeTextures() {
  const n = gradeSize
  const data = Array.from({ length: 3 }, () => new Uint8Array(4 * n ** 3))
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const gains = palettes(linear(x), linear(y), linear(z))
        const offset = 4 * (x + n * (y + n * z))
        for (let i = 0; i < 3; i++) {
          for (let c = 0; c < 3; c++) data[i][offset + c] = Math.round(gainUnit * gains[i + 1][c])
          data[i][offset + 3] = Math.round(gainUnit * gains[0][i])
        }
      }
  return data.map(values => {
    const lut = new Data3DTexture(values, n, n, n)
    lut.minFilter = lut.magFilter = LinearFilter
    lut.needsUpdate = true
    return lut
  })
}
