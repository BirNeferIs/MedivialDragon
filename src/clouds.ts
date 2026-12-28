import * as T from 'three/webgpu'
import {
  Break,
  Fn,
  If,
  Loop,
  cameraPosition,
  float,
  mix,
  positionWorld,
  smoothstep,
  texture3D,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { random, clamp, smooth } from './land'

// R holds a seamless humidity field. G is inverse distance to the nearest
// condensation centre and gives the billows round, scalloped edges.
function humidity() {
  const n = 64,
    values = new Uint8Array(2 * n ** 3),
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
  function billow(x: number, y: number, z: number) {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z)
    let nearest = 1
    for (let c = k - 1; c <= k + 1; c++)
      for (let b = j - 1; b <= j + 1; b++)
        for (let a = i - 1; a <= i + 1; a++) {
          const cell = 3 * ((a & 7) + 8 * (b & 7) + 64 * (c & 7))
          const dx = x - a - lattice[cell]
          const dy = y - b - lattice[cell + 1]
          const dz = z - c - lattice[cell + 2]
          nearest = Math.min(nearest, dx * dx + dy * dy + dz * dz)
        }
    return 1 - Math.sqrt(nearest)
  }
  for (let z = 0; z < n; z++)
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let density = 0
        for (let s = 4; s <= 32; s *= 2) density += (sample(x, y, z, s) * 2) / s
        const i = 2 * (x + y * n + z * n * n)
        values[i] = clamp(density * 1.27 - 0.08) * 255
        values[i + 1] = billow(x / 8, y / 8, z / 8) * 255
      }
  const volume = new T.Data3DTexture(values, n, n, n)
  volume.format = T.RGFormat
  volume.wrapR = volume.wrapS = volume.wrapT = T.RepeatWrapping
  volume.minFilter = volume.magFilter = T.LinearFilter
  volume.needsUpdate = true
  return volume
}

const altitude = 1800
const halfDepth = 370
const reach = 4900
const strides = [10, 14, 18, 24, 30].map(n => {
  const log = 0.58 / n
  return new T.Vector2(log, Math.expm1(log))
})

export class CloudBank {
  readonly mesh: T.Mesh
  private wind = uniform(0)
  private thin = uniform(0)
  private stride = uniform(strides[2].clone())
  constructor(
    sunDir: T.Node<'vec3'>,
    shade: T.Node<'vec3'>,
    lining: T.Node<'vec3'>,
    sunlight: T.Node<'vec3'>,
    horizon: T.Node<'vec3'>,
  ) {
    const volume = humidity()
    const mat = new T.MeshBasicNodeMaterial({
      transparent: true,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
    })
    mat.fragmentNode = Fn(() => {
      // The back face gives us the ray exit. Start at the nearer face of
      // the horizontal slab, or at the eye when flying between the billows.
      const ray = positionWorld.sub(cameraPosition)
      const dir = ray.normalize().toVar()
      const eye = cameraPosition.y.sub(altitude)
      const entry = eye.abs().sub(halfDepth).max(0).div(dir.y.abs().max(0.00001)).toVar()
      entry.greaterThanEqual(reach).discard()
      // All viewing directions share the same radial shells. Space them
      // logarithmically so nearby edges get extra samples and changing the
      // angle to the slab cannot draw horizontal stripes through the cloud.
      const first = entry.div(900).add(1).log().div(this.stride.x).floor()
      const start = first.mul(this.stride.x).exp().sub(1).mul(900)
      const end = ray.length().min(reach)
      const step = float(1).toVar()
      const scale = vec3(0.0004, 0.00063, 0.00037)
      const wind = vec3(0.5, 0.5, this.wind)
      const origin = vec3(cameraPosition.x, eye, cameraPosition.z)
      const lightStep = sunDir.mul(120).add(vec3(0, 39, 0))
      const rim = sunlight.mul(dir.dot(sunDir).clamp().pow(9).mul(0.46).add(0.036))
      const energy = vec3(0).toVar()
      const remaining = float(1).toVar()
      Loop({ type: 'float', start, end, update: step }, ({ i }) => {
        step.assign(i.add(900).mul(this.stride.y))
        const distance = i.add(step.mul(0.5))
        const position = origin.add(dir.mul(distance)).toVar()
        const coord = position.mul(scale).add(wind)
        const n = texture3D(volume, coord).level(float(0))
        const f = texture3D(volume, coord.mul(3.23)).level(float(0))
        const detail = texture3D(volume, coord.mul(8.52)).level(float(0)).r
        const h = position.y.div(halfDepth)
        const field = n.rg
          .dot(vec2(0.57, 0.17))
          .add(f.rg.dot(vec2(0.13, 0.08)))
          .add(detail.mul(0.05))
        const body = field.sub(h.mul(h).mul(0.24))
        const shape = smoothstep(0.52, 0.626, body).mul(smoothstep(0.72, 1, h.abs()).oneMinus())
        const far = smoothstep(1550, reach, distance)
        // Integrate extinction in metres, so crossing the layer sideways
        // or changing the quality level does not change the apparent density.
        const transmission = shape.mul(step).mul(far.oneMinus()).mul(-0.014).exp()
        // Two short steps back towards the sun approximate the shadow on
        // the underside. The smaller eddies still catch light at the rim.
        const shadow = (amount: number) => {
          const offset = lightStep.mul(amount)
          const sample = texture3D(volume, coord.add(offset.mul(scale))).level(float(0)).r
          const y = position.y.add(offset.y).div(halfDepth)
          return smoothstep(0.49, 0.69, sample.sub(y.mul(y).mul(0.27)))
        }
        If(shape.greaterThan(0.001), () => {
          const direct = shadow(1).mul(-1.85).sub(shadow(3).mul(1.1)).exp()
          const light = direct.mul(0.76).add(h.mul(0.32)).add(0.062).add(f.g.sub(0.5).mul(0.36)).clamp()
          const tint = mix(shade.mul(0.82), lining, light).add(rim.mul(shape.oneMinus()).mul(direct))
          energy.addAssign(mix(tint, horizon, far).mul(remaining).mul(transmission.oneMinus()))
          remaining.mulAssign(transmission)
        })
        If(remaining.lessThan(0.015), () => {
          Break()
        })
      })
      const alpha = remaining.oneMinus()
      return vec4(energy.div(alpha.max(0.0001)), alpha.mul(this.thin))
    })()
    this.mesh = new T.Mesh(new T.BoxGeometry(), mat)
    this.mesh.scale.set(14200, halfDepth * 2, 14200)
    this.mesh.position.y = altitude
    this.mesh.name = 'Xəzri • 3D cloud layer'
    this.mesh.renderOrder = 3
    this.mesh.frustumCulled = false
  }
  update(t: number, height: number, quality: number) {
    this.wind.value = t * 0.0036
    this.thin.value = smooth(370, 1230, height) * (1 - smooth(2490, 4050, height))
    this.stride.value.copy(strides[quality])
    this.mesh.visible = this.thin.value > 0.005 || t === 0
  }
}
