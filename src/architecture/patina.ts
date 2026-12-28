import type { Trim } from './atlas'

// Evaluate once per colour level. A dark seam in fired clay is dry mortar.
// A dark patch of bitumen is smoother than its dusty surroundings.
type Response = [height: number, roughness: number, metalness: number]
const ramp = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)))
const response: Record<Trim, (light: number) => Response> = {
  ashlar(r) {
    const stone = ramp(r, 140, 194)
    return [0.54 * stone + 0.28 * ramp(r, 130, 244), 0.97 - 0.25 * ramp(r, 150, 229), 0]
  },
  oak(r) {
    const grain = ramp(r, 85, 165)
    return [0.32 * ramp(r, 76, 122) + 0.18 * grain, 0.8 - 0.28 * grain, 0]
  },
  plaster: r => [0.16 * ramp(r, 205, 255), 0.94 - 0.12 * ramp(r, 196, 255), 0],
  smooth: r => [0.1 * ramp(r, 210, 255), 0.84 - 0.18 * ramp(r, 207, 255), 0],
  slate(r) {
    const tile = ramp(r, 90, 155)
    return [0.39 * tile, 0.91 - 0.3 * tile, 0]
  },
  mosaic(g) {
    const glaze = ramp(g, 75, 122)
    return [0.36 * glaze, 0.86 - 0.57 * glaze, 0]
  },
  stripe: r => [0.072 * ramp(r, 112, 252), 0.9 + 0.06 * ramp(r, 120, 244), 0],
  relief(r) {
    const carving = ramp(r, 152, 212)
    return [0.58 * carving, 0.93 - 0.21 * carving, 0]
  },
  girih(r) {
    const inlay = ramp(r, 129, 213)
    return [0.23 * ramp(r, 34, 141), 0.39 - 0.16 * inlay, 0.74 * inlay]
  },
  pitch(r) {
    const dust = ramp(r, 134, 206)
    return [0.25 * dust * dust, 0.3 + 0.48 * dust, 0]
  },
  gold(r) {
    const polished = ramp(r, 204, 252)
    return [0.074 * polished, 0.43 - 0.21 * polished, 0.57 + 0.31 * polished]
  },
  iron(r) {
    const polished = ramp(r, 154, 230)
    return [0.13 * polished, 0.62 - 0.29 * polished, 0.34 + 0.42 * polished]
  },
}

// Convert a quarter-resolution colour tile in place. R/A store tangent slopes and
// G/B store linear roughness/metalness. Clamp derivatives at each tile edge
// so a gilded strip cannot emboss the adjacent flat roof.
export function packFinish(
  data: Uint8ClampedArray,
  stride: number,
  name: Trim,
  left: number,
  top: number,
  width: number,
  height: number,
) {
  const table = new Uint8ClampedArray(256 * 3)
  for (let l = 0; l < 256; l++) {
    const [h, rough, metal] = response[name](l)
    table[l * 3] = h * 255
    table[l * 3 + 1] = rough * 255
    table[l * 3 + 2] = metal * 255
  }
  const field = new Uint8Array(width * height)
  const channel = name === 'mosaic' ? 1 : 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = ((y + top) * stride + x + left) * 4
      const k = data[i + channel] * 3
      field[y * width + x] = table[k]
      data[i + 1] = table[k + 1]
      data[i + 2] = table[k + 2]
    }
  }
  for (let y = 0; y < height; y++) {
    const above = Math.max(y - 1, 0) * width
    const below = Math.min(y + 1, height - 1) * width
    for (let x = 0; x < width; x++) {
      const i = ((y + top) * stride + x + left) * 4
      const l = y * width + Math.max(x - 1, 0)
      const r = y * width + Math.min(x + 1, width - 1)
      data[i] = 127.5 + (field[l] - field[r]) * 0.5
      // Canvas Y runs down the sheet, texture V runs up it.
      data[i + 3] = 127.5 + (field[below + x] - field[above + x]) * 0.5
    }
  }
}
