import * as T from 'three/webgpu'
import { instancedDynamicBufferAttribute, texture } from 'three/tsl'
import { clamp, noise, smooth } from '../land'

/**
 * Colour channels store the same eddies at three scales, so all smoke, embers
 * and flame share one upload. Alpha falls smoothly to zero at every edge.
 */
function makeSpriteMap() {
  const n = 192,
    data = new Uint8Array(n * n * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = ((x + 0.5) / n) * 2 - 1,
        v = ((y + 0.5) / n) * 2 - 1
      const r = Math.hypot(u, v)
      const a = noise(u * 4 + 80, v * 3 + 97)
      const b = noise(u * 9 + 2 * a, v * 8 + 3 * a)
      const c = noise(u * 17 + 2 * b, v * 19 - a)
      const d = noise(u * 34 + 2 * c, v * 34 + c)
      const cloud = clamp(0.61 + a * 0.26 + b * 0.21 + c * 0.15 + d * 0.08)
      const edge = smooth(1, 0.36, r + 0.17 * a + 0.14 * b + 0.09 * c + 0.032 * d)
      const warm = Math.hypot((u + 0.1 * b + 0.09 * a) * (1.1 + 0.4 * v), v + 0.24)
      const tongue = smooth(0.83, 0.21, warm + 0.12 * a + 0.14 * b + 0.12 * c)
      data.set(
        [
          clamp(cloud * (0.83 + edge * 0.27)) * 255,
          tongue * 255,
          (1 - clamp(r)) ** 1.5 * 255,
          smooth(1, 0.66, r) * edge * 255,
        ],
        4 * (x + y * n),
      )
    }
  const map = new T.DataTexture(data, n, n)
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

let atlas: T.DataTexture | undefined
export type Style = 'smoke' | 'flame' | 'spark'

/** WebGPURenderer handles billboarding and blending in three instanced draws. */
export class Sprites {
  readonly object: T.Sprite
  private readonly position: T.InstancedBufferAttribute
  private readonly shape: T.InstancedBufferAttribute
  private readonly tint: T.InstancedBufferAttribute
  private count = 0
  constructor(
    style: Style,
    private capacity: number,
  ) {
    const attr = (size: number) => new T.InstancedBufferAttribute(new Float32Array(capacity * size), size)
    this.position = attr(3)
    this.shape = attr(3)
    this.tint = attr(4)
    const xyz = instancedDynamicBufferAttribute<'vec3'>(this.position, 'vec3')
    const dim = instancedDynamicBufferAttribute<'vec3'>(this.shape, 'vec3')
    const col = instancedDynamicBufferAttribute<'vec4'>(this.tint, 'vec4')
    const sampler = texture((atlas ??= makeSpriteMap()))
    const m = new T.SpriteNodeMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: style === 'spark' ? T.AdditiveBlending : T.NormalBlending,
    })
    m.positionNode = xyz
    m.scaleNode = dim.xy
    m.rotationNode = dim.z
    if (style === 'smoke') {
      m.colorNode = col.rgb.mul(sampler.r.mul(0.77).add(0.41))
      m.opacityNode = sampler.a.mul(sampler.r.pow(1.27)).mul(col.w)
    } else if (style === 'flame') {
      m.colorNode = col.rgb.mul(sampler.g.mul(0.95).add(0.46))
      m.opacityNode = sampler.a.mul(sampler.g.mul(0.86).add(sampler.b)).min(1).mul(col.w)
    } else {
      m.colorNode = col.rgb
      m.opacityNode = sampler.b.mul(col.w)
    }
    this.object = new T.Sprite(m)
    this.object.name = 'FX · ' + style
    this.object.frustumCulled = false
    this.object.renderOrder = style === 'spark' ? 8 : style === 'flame' ? 7 : 6
  }
  push(
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    angle: number,
    r: number,
    g: number,
    b: number,
    alpha: number,
  ) {
    const i = this.count
    if (i === this.capacity || alpha < 0.0001) return
    this.position.setXYZ(i, x, y, z)
    this.shape.setXYZ(i, width, height, angle)
    this.tint.setXYZW(i, r, g, b, Math.min(1, alpha))
    this.count++
  }
  flush() {
    this.object.count = this.count
    this.object.visible = this.count > 0
    if (this.count > 0) {
      this.position.needsUpdate = this.shape.needsUpdate = this.tint.needsUpdate = true
    }
    this.count = 0
  }
}

/** Angular fragments used for shattered ice, stone debris and crystal spray. */
export class Fragments {
  readonly mesh: T.InstancedMesh
  private count = 0
  private readonly piece = new T.Object3D()
  private readonly color = new T.Color()
  constructor() {
    const positions = [
      0, 1, 0, 0.77, -0.11, 0.28, -0.22, 0.19, 0.61, -0.51, -0.23, -0.07, -0.02, 0.08, -0.9, 0, -0.7, 0,
    ]
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    g.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1])
    const material = new T.MeshStandardMaterial({ flatShading: true, metalness: 0.29, roughness: 0.21 })
    this.mesh = new T.InstancedMesh(g.toNonIndexed(), material, 768)
    this.mesh.geometry.computeVertexNormals()
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.setColorAt(0, this.color)
    this.mesh.name = 'FX · fragments'
    this.mesh.frustumCulled = false
    this.mesh.castShadow = false
  }
  push(
    x: number,
    y: number,
    z: number,
    s: number,
    height: number,
    ax: number,
    ay: number,
    az: number,
    r: number,
    g: number,
    b: number,
  ) {
    const i = this.count
    if (i >= 768) return
    this.piece.position.set(x, y, z)
    this.piece.rotation.set(ax, ay, az)
    this.piece.scale.set(s, height, s)
    this.piece.updateMatrix()
    this.mesh.setMatrixAt(i, this.piece.matrix)
    this.mesh.setColorAt(i, this.color.setRGB(r, g, b))
    this.count++
  }
  flush() {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    if (this.count > 0) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.mesh.instanceColor!.needsUpdate = true
    }
    this.count = 0
  }
}
