import * as T from 'three/webgpu'
import { Break, Fn, If, float, mix, smoothstep, texture3D, uniform, vec3, vec4 } from 'three/tsl'
import { RaymarchingBox } from 'three/addons/tsl/utils/Raymarching.js'
import { random, clamp, smooth } from './land'

// A small seamless 3D noise tile shared by the billows and their high-frequency edges.
function humidity() {
  const n = 64,
    values = new Uint8Array(n ** 3),
    rand = random(584)
  const lattice = Float32Array.from({ length: 32 ** 3 }, () => rand())
  function sample(x: number, y: number, z: number, s: number) {
    const f = s / n,
      i = Math.floor(x * f),
      j = Math.floor(y * f),
      k = Math.floor(z * f)
    const u = smooth(0, 1, x * f - i),
      v = smooth(0, 1, y * f - j),
      w = smooth(0, 1, z * f - k)
    const d = s - 1
    function row(b: number, c: number) {
      const start = ((b & d) << 5) + ((c & d) << 10)
      return lattice[start + (i & d)] * (1 - u) + lattice[start + ((i + 1) & d)] * u
    }
    return (
      (row(j, k) * (1 - v) + row(j + 1, k) * v) * (1 - w) +
      (row(j, k + 1) * (1 - v) + row(j + 1, k + 1) * v) * w
    )
  }
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let density = 0
        for (let s = 4; s <= 32; s *= 2) density += (sample(x, y, z, s) * 2) / s
        values[x + y * n + z * n * n] = clamp(density * 1.27 - 0.08) * 255
      }
  const volume = new T.Data3DTexture(values, n, n, n)
  volume.format = T.RedFormat
  volume.wrapR = volume.wrapS = volume.wrapT = T.RepeatWrapping
  volume.minFilter = volume.magFilter = T.LinearFilter
  volume.needsUpdate = true
  return volume
}

export class CloudBank {
  readonly mesh: T.Mesh
  private wind = uniform(0)
  private thin = uniform(0)
  private day = uniform(1)
  private steps = uniform(18)
  constructor() {
    const volume = humidity()
    const mat = new T.MeshBasicNodeMaterial({
      transparent: true,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
    })
    mat.fragmentNode = Fn(() => {
      const energy = vec3(0).toVar()
      const remaining = float(1).toVar()
      const shade = mix(vec3(0.017, 0.023, 0.05), vec3(0.38, 0.31, 0.26), this.day)
      const sun = mix(vec3(0.09, 0.18, 0.33), vec3(1.45, 1.29, 1.09), this.day)
      RaymarchingBox(this.steps, ({ positionRay, stepSize }) => {
        const coord = positionRay.mul(vec3(4.8, 0.54, 4.8)).add(vec3(0.5, 0.51, this.wind))
        const n = texture3D(volume, coord).level(float(0)).r
        const f = texture3D(volume, coord.mul(3.1)).level(float(0)).r
        const edge = positionRay.y.abs().mul(2)
        const field = smoothstep(0.37, 0.74, n.mul(0.77).add(f.mul(0.23)).sub(edge.pow(2).mul(0.23)))
        const density = field.mul(stepSize).mul(7.5).min(0.86)
        const light = positionRay.y.add(0.58).add(f.mul(0.3)).sub(field.mul(0.25)).clamp()
        energy.addAssign(mix(shade, sun, light).mul(density).mul(remaining))
        remaining.mulAssign(density.oneMinus())
        If(remaining.lessThan(0.015), () => {
          Break()
        })
      })
      const alpha = remaining.oneMinus()
      return vec4(energy.div(alpha.max(0.01)), alpha.mul(this.thin))
    })()
    this.mesh = new T.Mesh(new T.BoxGeometry(), mat)
    this.mesh.scale.set(10800, 690, 10800)
    this.mesh.position.y = 1800
    this.mesh.name = 'Xəzri • 3D cloud layer'
    this.mesh.renderOrder = 3
    this.mesh.frustumCulled = false
  }
  update(t: number, day: number, height: number, quality: number) {
    this.day.value = day
    this.wind.value = t * 0.007
    this.thin.value = smooth(590, 1280, height) * (1 - smooth(2300, 4000, height))
    this.steps.value = [10, 14, 18, 24, 30][quality]
    this.mesh.visible = this.thin.value > 0.005 || t === 0
  }
}
