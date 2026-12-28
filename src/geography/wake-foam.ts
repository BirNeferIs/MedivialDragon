import * as T from 'three/webgpu'
import { windAt, type Collision } from '../flight'
import { clamp, noise, smooth, type Heightfield } from '../land'
import { seaLevel, waveBands, waveProfiles } from './waves'

// The long axis wraps. Warp both ridges together at the coarsest scale,
// then break each up independently into the white lip and streaks of bubbles.
function foamMap() {
  const w = 256,
    h = 96
  const rgba = new Uint8Array(w * h * 4)
  for (let i = 0; i < w; i++) {
    const u = i / w,
      t = smooth(0, 1, u)
    const tile = (n: number, v: number) => noise(u * n, v) * (1 - t) + noise((u - 1) * n, v) * t
    const curl = 0.092 * tile(5, 8) + 0.061 * tile(11, 14)
    for (let j = 0; j < h; j++) {
      const v = (j + 0.5) / h
      const broad = tile(14, v * 5)
      const fine = tile(48, v * 21 + broad)
      const froth = tile(128, v * 65 + fine)
      const x = v + curl + 0.09 * broad + 0.058 * fine + 0.022 * froth
      const peak = smooth(0.175, 0, Math.abs(x - 0.66))
      const seam = smooth(0.106, 0, Math.abs(x - 0.35 + 0.07 * tile(7, 40)))
      const wash = smooth(0.43, 0, Math.abs(x - 0.48))
      const bubbles = 0.32 * broad + 0.5 * fine + 0.45 * froth
      const density = peak + 0.52 * seam + 0.37 * wash + bubbles
      const fade = smooth(0, 0.21, v) * smooth(1, 0.82, v)
      const white = clamp(density + 0.2)
      const k = (i + j * w) * 4
      rgba[k] = 66 + 189 * white
      rgba[k + 1] = 177 + 78 * white
      rgba[k + 2] = 198 + 57 * white
      rgba[k + 3] = 255 * fade * smooth(0.01, 1.12, density)
    }
  }
  const map = new T.DataTexture(rgba, w, h)
  map.wrapS = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 2
  map.needsUpdate = true
  return map
}

const stride = 6
let map: T.DataTexture | undefined

/** Two narrow ribbons per emitter. All strips share one draw and only the
 * occupied prefix of the buffers is updated. No water shader or depth copy. */
export class Foam {
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>
  private readonly position: T.BufferAttribute
  private readonly color: T.BufferAttribute
  private readonly uv: T.BufferAttribute
  private readonly index: T.BufferAttribute
  private rows = 0
  private indices = 0
  private time = 0
  private wind = 0
  private profile = waveProfiles[0]
  private eye = new T.Vector3()

  constructor(
    private readonly land: Heightfield,
    capacity: number,
  ) {
    const vertices = capacity * stride
    const dynamic = (size: number) =>
      new T.BufferAttribute(new Float32Array(vertices * size), size).setUsage(T.DynamicDrawUsage)
    this.position = dynamic(3)
    this.uv = dynamic(2)
    this.color = dynamic(4)
    this.index = new T.BufferAttribute(new Uint16Array(capacity * 24), 1).setUsage(T.DynamicDrawUsage)
    const normal = new T.BufferAttribute(new Float32Array(vertices * 3), 3)
    for (let i = 0; i < vertices; i++) normal.setY(i, 1)
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('normal', normal)
    geometry.setAttribute('position', this.position)
    geometry.setAttribute('color', this.color)
    geometry.setAttribute('uv', this.uv)
    geometry.setIndex(this.index)
    const material = new T.MeshLambertMaterial({
      map: (map ??= foamMap()),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
    })
    this.mesh = new T.Mesh(geometry, material)
    this.mesh.name = 'Xəzər · köpük'
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.visible = false
  }

  begin(time: number, quality: number, eye: T.Vector3) {
    this.rows = this.indices = 0
    this.time = time
    this.wind = 0.86 + 0.14 * windAt(time)
    this.profile = waveProfiles[quality]
    this.eye.copy(eye)
  }

  // Mirror swell() at the ribbon vertices, including the radial grid's
  // distance cutoff. The small lift clears linear interpolation of the sea.
  surface(x: number, z: number, depth: number) {
    const { near, angle } = this.profile
    const r = Math.sqrt((x - this.eye.x) ** 2 + (z - this.eye.z) ** 2)
    const span = Math.max(near + r * angle, this.eye.y * 0.012)
    let y = 0
    for (const { length, amplitude, kx, kz, phase, omega } of waveBands) {
      if (span >= length * 0.34) break
      const scale = 1 - smooth(length * 0.13, length * 0.34, span)
      y += Math.sin(x * kx + z * kz - this.time * omega + phase) * amplitude * scale
    }
    return seaLevel + y * this.wind * smooth(0.2, 4, depth)
  }

  row(
    collision: Collision,
    connect: boolean,
    x: number,
    z: number,
    dx: number,
    dz: number,
    radius: number,
    halfWidth: number,
    along: number,
    opacity: number,
    bias: number,
  ) {
    const start = this.rows * stride
    if (start >= this.position.count) return
    this.rows++
    for (let i = 0; i < stride; i++) {
      // Always traverse left-to-right, so both strips face the sky.
      const side = i < 3 ? -1 : 1
      const across = (i % 3) - 1
      const offset = side * radius + across * halfWidth
      const px = x + dz * offset,
        pz = z - dx * offset
      const depth = -this.land.ground(px, pz)
      const alpha = collision.iceAt(px, pz) ? 0 : smooth(0.08, 0.65, depth) * opacity * (1 + side * bias)
      const lift = 0.042 + (across === 0 ? 0.082 * alpha : 0)
      const j = start + i
      this.position.setXYZ(j, px, this.surface(px, pz, depth) + lift, pz)
      this.color.setXYZW(j, 1.05, 1.15, 1.18, clamp(alpha))
      this.uv.setXY(j, along / 12 + 0.173 * side - this.time * 0.039, 0.5 + 0.5 * across * side)
      if (connect && i % 3 !== 2) {
        const a = j - stride
        this.index.setX(this.indices++, a)
        this.index.setX(this.indices++, a + 1)
        this.index.setX(this.indices++, j)
        this.index.setX(this.indices++, a + 1)
        this.index.setX(this.indices++, j + 1)
        this.index.setX(this.indices++, j)
      }
    }
  }
  flush() {
    this.mesh.visible = this.indices > 0
    this.mesh.geometry.setDrawRange(0, this.indices)
    if (!this.indices) return
    for (const attr of [this.position, this.uv, this.color, this.index]) {
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, attr === this.index ? this.indices : this.rows * stride * attr.itemSize)
      attr.needsUpdate = true
    }
  }
}
