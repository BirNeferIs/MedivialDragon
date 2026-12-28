import * as T from 'three/webgpu'
import { mix, pass, texture3D, uniform, vec4 } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { clamp, smooth } from './land'

const size = 17
type Palette = 'sunset' | 'yanardag' | 'frost'
// Gain LUTs indexed by compressed, linear RGB. A multiplicative lookup retains
// highlights above 1.0 so ACES can roll off fire, ice and solar reflections.
function grade(palette: Palette) {
  const data = new Uint8Array(4 * size ** 3)
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const r = x / (size - 1),
          g = y / (size - 1),
          b = z / (size - 1)
        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
        const shadows = 1 - smooth(0.02, 0.44, luma)
        const highlights = smooth(0.45, 0.93, luma)
        const fire = smooth(0.07, 0.66, r - b)
        const ice = smooth(0.02, 0.6, b - r)
        const mid = 1 - highlights - shadows
        const channel =
          palette === 'sunset'
            ? [1 + 0.055 * mid - 0.035 * shadows, 1 + 0.014 * mid, 1 + 0.11 * shadows - 0.049 * mid]
            : palette === 'yanardag'
              ? [
                  0.94 + 0.22 * fire,
                  1 + 0.03 * mid + 0.04 * fire,
                  1 + 0.13 * shadows + 0.046 * ice - 0.117 * fire,
                ]
              : [
                  0.89 + 0.12 * fire + 0.04 * highlights,
                  1.038 + 0.052 * ice,
                  1.12 + 0.063 * ice + 0.052 * shadows,
                ]
        const offset = 4 * (x + size * (y + size * z))
        for (let c = 0; c < 3; c++) data[offset + c] = Math.round(255 * clamp(channel[c] * 0.5))
        data[offset + 3] = 255
      }
  const result = new T.Data3DTexture(data, size, size, size)
  result.minFilter = result.magFilter = T.LinearFilter
  result.needsUpdate = true
  return result
}

export class Look {
  private day = uniform(1)
  private ice = uniform(0)
  readonly pipeline: T.RenderPipeline
  constructor(renderer: T.WebGPURenderer, scene: T.Scene, camera: T.Camera) {
    const color = pass(scene, camera).getTextureNode('output')
    const hdr = color.add(bloom(color, 0.31, 0.44, 1.18)).rgb.max(0)
    const coord = hdr
      .div(hdr.add(1))
      .mul((size - 1) / size)
      .add(0.5 / size)
    const lookup = (key: Palette) => texture3D(grade(key), coord).rgb.mul(2)
    const gain = mix(mix(lookup('yanardag'), lookup('sunset'), this.day), lookup('frost'), this.ice)
    this.pipeline = new T.RenderPipeline(renderer, vec4(hdr.mul(gain), 1))
  }
  update(daylight: number, ice: boolean, dt: number) {
    this.day.value = daylight
    const blend = ice ? 0.82 : 0
    this.ice.value = dt ? T.MathUtils.damp(this.ice.value, blend, 3, dt) : blend
  }
}
