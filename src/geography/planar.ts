import * as T from 'three/webgpu'
import {
  Fn,
  If,
  cameraPosition,
  positionWorld,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { HALF, RES, STEP, smooth, type Heightfield } from '../land'
import { seaLevel } from './waves'

const reach = [0, 0, 166, 242, 340]
const ceiling = [0, 0, 52, 84, 128]
const resolution = [0, 0, 336, 480, 672]
const interval = [0, 0, 1000 / 24, 1000 / 30, 1000 / 45]
const block = 8
const tile = block * STEP
const width = RES / block

/** Mirror both the eye and its local up axis so the camera stays right-handed.
 * Replace the near plane with the waterline. Clip-space depth starts at -w
 * in WebGL and at zero in WebGPU. In both cases the far corner stays at +w. */
export class MirrorCamera extends T.PerspectiveCamera {
  private plane = new T.Plane()
  private clip = new T.Vector4()
  private corner = new T.Vector4()

  reflect(source: T.PerspectiveCamera, system: T.CoordinateSystem) {
    this.coordinateSystem = system
    this.position.copy(source.position)
    this.position.y = 2 * seaLevel - source.position.y
    const q = source.quaternion
    this.quaternion.set(-q.x, q.y, -q.z, q.w)
    this.near = source.near
    this.far = source.far
    this.aspect = source.aspect
    this.fov = source.fov
    this.zoom = source.zoom / 1.12 // guard band for ripples and camera motion
    this.updateMatrixWorld()
    this.updateProjectionMatrix()
    const p = this.plane.setComponents(0, 1, 0, -seaLevel).applyMatrix4(this.matrixWorldInverse)
    const clip = this.clip.set(p.normal.x, p.normal.y, p.normal.z, p.constant)
    this.corner.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(this.projectionMatrixInverse)
    const dot = clip.dot(this.corner)
    if (dot < 0.0001) return false
    const gl = system === T.WebGLCoordinateSystem
    clip.multiplyScalar((gl ? 2 : 1) / dot)
    const m = this.projectionMatrix.elements
    m[2] = clip.x
    m[6] = clip.y
    m[10] = clip.z + (gl ? 1 : 0)
    m[14] = clip.w
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert()
    return true
  }
}

/** A single linear HDR capture for all visible sea and floating ice. */
export class PlanarReflection {
  private readonly camera = new MirrorCamera()
  private readonly target = new T.RenderTarget(1, 1, { type: T.HalfFloatType })
  private readonly projector = uniform(new T.Matrix4())
  private readonly strength = uniform(0)
  private readonly radius = uniform(1)
  readonly weight = smoothstep(0.55, 1, cameraPosition.sub(positionWorld).length().div(this.radius))
    .oneMinus()
    .mul(this.strength)
  private readonly receivers = new WeakSet<T.Material>()
  private readonly wet = new Uint8Array(width * width)
  private readonly bounds = new T.Box3()
  private readonly frustum = new T.Frustum()
  private readonly matrix = new T.Matrix4()
  private readonly sphere = new T.Sphere()
  private readonly size = new T.Vector2()
  private readonly eye = new T.Vector3()
  private readonly orientation = new T.Quaternion()
  private last = -Infinity

  constructor(land: Heightfield) {
    this.target.texture.name = 'Xəzər · planar reflection'
    for (let z = 0; z < RES; z++)
      for (let x = 0; x < RES; x++)
        if (land.data[x + z * (RES + 1)] < seaLevel)
          this.wet[Math.floor(x / block) + width * Math.floor(z / block)] = 1
  }

  sample(material: T.Material, normal?: T.Node<'vec3'>) {
    this.receivers.add(material)
    return Fn(() => {
      const result = vec4(0).toVar()
      If(this.strength.greaterThan(0), () => {
        // Reproject into the camera that produced the texture even between
        // captures. The texture origin is top left on both TSL backends.
        const flat = normal ? vec3(positionWorld.x, seaLevel, positionWorld.z) : positionWorld
        const delta = cameraPosition.sub(flat)
        const clip = this.projector.mul(vec4(flat, 1))
        const uv = clip.xy.div(clip.w.max(0.01)).mul(vec2(0.5, -0.5)).add(0.5).toVar()
        if (normal) {
          const v = delta.normalize()
          const across = normal.xz.dot(vec2(v.z, v.x.negate()))
          const along = normal.xz.dot(v.xz)
          // A face tilted toward us reflects higher into the sky. Compress
          // the offset near the horizon to keep the hull at its waterline.
          const distortion = v.y.mul(0.85).min(0.11)
          uv.addAssign(vec2(across.mul(0.052), along.mul(distortion).negate()))
        }
        const border = uv.min(uv.oneMinus())
        const fade = smoothstep(0, 0.046, border.x.min(border.y)).mul(this.weight)
        result.assign(vec4(texture(this.target.texture, uv, 0).rgb, fade))
      })
      return result
    })()
  }

  // The radial water grid extends below the entire map. Its bounding sphere
  // cannot tell us whether any actual shoreline or water is in view.
  visible(cam: T.PerspectiveCamera, quality: number) {
    const y = cam.position.y
    if (quality < 2 || y <= seaLevel || y >= ceiling[quality]) return false
    cam.updateMatrixWorld()
    this.matrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.matrix, cam.coordinateSystem)
    const { x, z } = cam.position
    const r = reach[quality]
    const edge = (n: number) => Math.floor((n + HALF) / tile)
    for (let j = edge(z - r); j <= edge(z + r); j++)
      for (let i = edge(x - r); i <= edge(x + r); i++) {
        if (i >= 0 && j >= 0 && i < width && j < width && !this.wet[i + j * width]) continue
        const a = i * tile - HALF,
          b = j * tile - HALF
        this.bounds.min.set(a - STEP, -0.3, b - STEP)
        this.bounds.max.set(a + tile + STEP, 0.2, b + tile + STEP)
        if (this.bounds.distanceToPoint(cam.position) <= r && this.frustum.intersectsBox(this.bounds))
          return true
      }
    return false
  }

  render(renderer: T.WebGPURenderer, scene: T.Scene, cam: T.PerspectiveCamera, quality: number) {
    if (!this.visible(cam, quality)) {
      this.strength.value = 0
      this.last = -Infinity
      return
    }
    const now = performance.now()
    const height = ceiling[quality]
    this.strength.value = 1 - smooth(height * 0.64, height, cam.position.y)
    if (
      now - this.last < interval[quality] &&
      this.radius.value === reach[quality] &&
      this.eye.distanceToSquared(cam.position) < 3 ** 2 &&
      Math.abs(this.orientation.dot(cam.quaternion)) > 0.999 &&
      Math.abs(this.camera.fov - cam.fov) < 2 &&
      this.camera.aspect === cam.aspect
    )
      return
    if (!this.camera.reflect(cam, renderer.coordinateSystem)) {
      this.strength.value = 0
      return
    }
    this.radius.value = reach[quality]
    this.eye.copy(cam.position)
    this.orientation.copy(cam.quaternion)
    this.projector.value.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
    renderer.getDrawingBufferSize(this.size)
    const scale = Math.min(0.5, resolution[quality] / Math.max(this.size.x, this.size.y))
    this.target.setSize(
      Math.max(1, Math.round(this.size.x * scale)),
      Math.max(1, Math.round(this.size.y * scale)),
    )

    const target = renderer.getRenderTarget()
    const face = renderer.getActiveCubeFace()
    const mip = renderer.getActiveMipmapLevel()
    const draw = renderer.getRenderObjectFunction()
    const sun = scene.children.find(
      (o): o is T.DirectionalLight => o instanceof T.DirectionalLight && o.castShadow,
    )
    const shadow = sun?.shadow
    const auto = shadow?.autoUpdate ?? false
    const pending = shadow?.needsUpdate ?? false
    // Reuse the previous sun shadow. Never feed a receiver back into its
    // own render target, or repeat world-scale foliage and particle passes.
    try {
      if (shadow) shadow.autoUpdate = shadow.needsUpdate = false
      renderer.setRenderTarget(this.target)
      renderer.setRenderObjectFunction((...args) => {
        const [object, , , geometry, material] = args
        if (this.receivers.has(material) || !(object instanceof T.Mesh)) return
        const sky = object.renderOrder < 0 && !material.depthWrite
        if (!sky) {
          if (!object.frustumCulled || (object instanceof T.InstancedMesh && object.count > 512)) return
          const sphere =
            object instanceof T.SkinnedMesh || object instanceof T.InstancedMesh
              ? object.boundingSphere
              : geometry.boundingSphere
          if (sphere) {
            this.sphere.copy(sphere).applyMatrix4(object.matrixWorld)
            if (this.sphere.radius > 900 || this.sphere.distanceToPoint(this.eye) > this.radius.value * 1.55)
              return
          }
        }
        renderer.renderObject(...args)
      })
      renderer.render(scene, this.camera)
      this.last = now
    } finally {
      renderer.setRenderObjectFunction(draw)
      renderer.setRenderTarget(target, face, mip)
      if (shadow) {
        shadow.autoUpdate = auto
        shadow.needsUpdate = pending
      }
    }
  }
}
