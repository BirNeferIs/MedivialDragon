import * as T from 'three/webgpu'
import { mix, smoothstep, texture, uniform, uv, vec2 } from 'three/tsl'
import type { Breath } from '../effects-api'
import { noise, clamp } from '../land'
import type { Sprites, Fragments } from './sprites'

const steps = 96,
  sheets = 6
const TAU = Math.PI * 2
function turbulence() {
  const n = 256,
    data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x / n,
        v = y / n
      let f = 0,
        amp = 0.36
      for (let j = 3; j <= 48; j *= 2) {
        // Periodic along the jet's axis, irregular across the flame.
        f += amp * (noise(u * j, v * j) * (1 - u) + noise((u - 1) * j, v * j) * u)
        amp *= 0.59
      }
      data.set([255 * clamp(f + 0.5), 0, 0, 255], 4 * (y * n + x))
    }
  const t = new T.DataTexture(data, n, n)
  t.generateMipmaps = true
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.needsUpdate = true
  return t
}

export class Jet {
  readonly mesh: T.Mesh
  private readonly pos = new T.BufferAttribute(new Float32Array((steps + 1) * 2 * 3 * sheets), 3)
  private readonly forward = new T.Vector3()
  private readonly lateral = new T.Vector3()
  private readonly up = new T.Vector3()
  private readonly point = new T.Vector3()
  private readonly swirl = new T.Vector3()
  private readonly t = uniform(0)
  private readonly edge = uniform(new T.Color())
  private readonly core = uniform(new T.Color())
  constructor() {
    const g = new T.BufferGeometry()
    const uvs: number[] = [],
      indices: number[] = []
    for (let j = 0; j < sheets; j++)
      for (let i = 0; i <= steps; i++) {
        const k = (j * (steps + 1) + i) * 2
        const u = i / steps
        uvs.push(u + j * 0.16, 0, u + j * 0.16, 1)
        if (i < steps) indices.push(k, k + 1, k + 3, k, k + 3, k + 2)
      }
    g.setAttribute('position', this.pos.setUsage(T.DynamicDrawUsage))
    g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
    g.setIndex(indices)

    const material = new T.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      fog: false,
    })
    material.forceSinglePass = true
    const tex = turbulence()
    const p = vec2(uv().x.mul(5).sub(this.t.mul(3)), uv().y)
    const n = texture(tex, p)
      .r.mul(0.65)
      .add(texture(tex, p.mul(2.6).add(this.t.mul(0.73))).r.mul(0.35))
    const radial = uv().y.mul(2).sub(1).abs()
    const heat = radial.oneMinus().mul(0.66).add(n.mul(0.8))
    material.colorNode = mix(this.edge, this.core, smoothstep(0.63, 1.18, heat).pow(2.65))
    material.opacityNode = smoothstep(0.36, 0.87, heat)
      .mul(smoothstep(0, 0.33, radial.oneMinus()))
      .mul(0.98)
    this.mesh = new T.Mesh(g, material)
    this.mesh.name = 'FX · dragon breath'
    this.mesh.renderOrder = 5
    this.mesh.frustumCulled = false
  }

  private offset(u: number, j: number, time: number, r: number) {
    const a = u * 26 - j * 2.21 - time * 13.4,
      b = u * 61 + j * 3.73 - time * 26
    const d = (0.074 + j * 0.071) * r
    this.swirl.copy(this.point)
    this.swirl.addScaledVector(this.lateral, (Math.sin(a) + Math.sin(b) * 0.27) * d)
    this.swirl.addScaledVector(this.up, (Math.cos(a) + Math.cos(b) * 0.42) * d)
  }

  update(beam: Breath, t: number, sparks: Sprites, vapour: Sprites, fragments: Fragments, quality: number) {
    const { from, to, ice, power } = beam
    const blue = ice || power
    this.forward.subVectors(to, from)
    const distance = this.forward.length()
    if (distance < 0.01) {
      this.mesh.visible = false
      return
    }
    this.forward.divideScalar(distance)
    if (Math.abs(this.forward.y) > 0.998) this.lateral.set(0, 0, 1)
    else this.lateral.set(0, 1, 0)
    this.lateral.cross(this.forward).normalize()
    this.up.crossVectors(this.forward, this.lateral).normalize()
    this.t.value = t
    this.edge.value
      .setHex(ice ? (power ? 0x5b66ff : 0x3175ff) : power ? 0x0578ff : 0xff2800)
      .multiplyScalar(1.52)
    this.core.value.setHex(blue ? 0xabfaff : 0xffca72).multiplyScalar(power ? 4.5 : 3.4)
    this.mesh.visible = true
    const size = Math.min(9, distance * 0.062) * (power ? 1.4 : 1)
    for (let i = 0; i <= steps; i++) {
      const u = i / steps
      const r = 0.38 + size * u ** 0.76
      this.point.lerpVectors(from, to, u)
      for (let j = 0; j < sheets; j++) {
        this.offset(u, j, t, r)
        const a = (TAU * j) / sheets + u * 4.6 - t * 3.5
        const width =
          r *
          (0.9 - j * 0.072) *
          (0.91 + 0.12 * Math.cos(t * 23 - 42 * u + j * 3) + 0.08 * Math.sin(u * 82 - t * 21))
        const cos = width * Math.cos(a),
          sin = width * Math.sin(a)
        const k = (j * (steps + 1) + i) * 2
        const { x, y, z } = this.swirl
        const dx = this.lateral.x * cos + this.up.x * sin
        const dy = this.lateral.y * cos + this.up.y * sin
        const dz = this.lateral.z * cos + this.up.z * sin
        this.pos.setXYZ(k, x + dx, y + dy, z + dz)
        this.pos.setXYZ(k + 1, x - dx, y - dy, z - dz)
      }
    }
    this.pos.needsUpdate = true
    // Wisps drift more slowly than the ionised core. Sparks accelerate downwind.
    const count = quality === 0 ? 62 : 122
    for (let i = 0; i < count; i++) {
      const u = (t * (0.62 + 0.04 * (i % 11)) + i * 0.6180339) % 1
      const r = 0.28 + size * u ** 0.76
      const a = 2.4 * i + u * 6,
        w = (0.5 + 0.09 * (i % 12)) * r
      this.point.lerpVectors(from, to, u)
      this.point.addScaledVector(this.lateral, Math.sin(a) * w)
      this.point.addScaledVector(this.up, Math.cos(a) * w)
      const { x, y, z } = this.point
      const s = (0.06 + 0.018 * (i % 6)) * r
      if (i % 3 === 0) {
        const f = 2.2 * r
        vapour.push(x, y, z, f, f, a, blue ? 0.07 : 1.12, blue ? 0.49 : 0.09, blue ? 0.98 : 0.008, 0.45)
        sparks.push(
          x,
          y,
          z,
          f * 1.5,
          f * 1.5,
          a,
          blue ? 0.05 : 0.95,
          blue ? 0.28 : 0.075,
          blue ? 0.6 : 0.009,
          0.31,
        )
      } else if (ice) {
        fragments.push(x, y, z, s * 0.39, s * 1.47, a, t * 6, i + t * 11, 0.65, 1.14, 1.88)
      } else {
        sparks.push(x, y, z, s, s * 4.2, a, blue ? 0.27 : 4.5, blue ? 2.95 : 1.1, blue ? 4.7 : 0.09, 0.92)
      }
    }
    const flare = 1 + size * (1 + 0.15 * Math.sin(39 * t))
    sparks.push(
      to.x,
      to.y + 0.18,
      to.z,
      flare * 3.6,
      flare * 2.8,
      0,
      blue ? 0.22 : 2,
      blue ? 1.52 : 0.47,
      blue ? 3 : 0.053,
      0.85,
    )
    for (let i = 0; i < (quality === 0 ? 11 : 27); i++) {
      const a = i * 2.41,
        w = (1.75 * t + i * 0.618) % 1
      const d = flare * (0.12 + w * 1.4)
      const x = to.x + Math.sin(a) * d,
        y = to.y + flare * (0.05 + 2.9 * w * (1 - w)),
        z = to.z + Math.cos(a) * d
      const s = flare * (0.12 - 0.08 * w)
      sparks.push(x, y, z, s * 0.56, s * 3.5, a, blue ? 0.32 : 4, blue ? 2.5 : 0.85, blue ? 6 : 0.09, 1 - w * w)
    }
  }
}
