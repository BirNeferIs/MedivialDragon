import * as T from 'three/webgpu'
import { dot, mix, positionView, renderGroup, smoothstep, texture, uniform, vec2 } from 'three/tsl'
import { smooth, type Heightfield } from './land'

// Half extents in the plane facing the light. The lower vertical extent
// resolves thin wings and feet even with the sun low over the Caspian.
const profiles = [
  { size: 1024, x: 128, y: 76 },
  { size: 1792, x: 172, y: 100 },
  { size: 2176, x: 188, y: 110 },
  { size: 2560, x: 200, y: 120 },
]

const distance = 780
const capacity = profiles[profiles.length - 1].size

// A receiver can be hidden during a profile change (LOD, a reflection or
// another render context). Keep its depth binding alive. Only rasterize
// the centred square at this profile's resolution in the shared target.
class SunMap extends T.ShadowNode {
  size = capacity

  renderShadow({ renderer, scene }: T.NodeFrame) {
    const { shadow, size } = this
    if (!renderer || !scene || !shadow.map) return
    const margin = (capacity - size) / 2
    shadow.map.viewport.set(margin, margin, size, size)
    shadow.updateMatrices(this.light)
    renderer.render(scene, shadow.camera)
  }
}

export class SunShadow {
  private profile = -1
  private readonly right = new T.Vector3()
  private readonly up = new T.Vector3()
  private readonly focus = new T.Vector3()
  private readonly map: SunMap
  private readonly size = uniform(capacity).setGroup(renderGroup)

  constructor(
    private readonly key: T.DirectionalLight,
    private readonly land: Heightfield,
  ) {
    key.castShadow = true
    this.map = new SunMap(key)
    key.shadow.shadowNode = this.map
    key.shadow.mapSize.setScalar(capacity)
    key.shadow.filterNode = ({ depthTexture, shadowCoord }) => {
      // A smooth ellipsoid fits inside all six faces of the shadow frustum.
      // In particular, long sunset shadows fade before the depth cutoff.
      const p = shadowCoord.mul(2).sub(1)
      const fade = smoothstep(0.36, 0.99, dot(p, p))

      // A separable 3 x 3 tent, interpolated between texel centres. Merge
      // adjacent weights into four hardware PCF taps. No rotating screen
      // noise, so a stationary edge stays put as the chase camera banks.
      const coord = shadowCoord.xy
        .sub(0.5)
        .mul(this.size)
        .add((capacity - 1) / 2)
      const fraction = coord.fract()
      const centre = coord.floor().add(0.5)
      const edge = mix(0.115, 0.31, smoothstep(12, 135, positionView.z.negate()))
      const right = mix(edge, edge.oneMinus(), fraction)
      const left = right.oneMinus()
      const lo = centre.sub(fraction.oneMinus().mul(edge).div(left)).div(capacity)
      const hi = centre.add(1).add(fraction.mul(edge).div(right)).div(capacity)
      const sample = (uv: T.Node<'vec2'>) => texture<'float'>(depthTexture, uv).compare(shadowCoord.z)
      const a = mix(sample(lo), sample(vec2(hi.x, lo.y)), right.x)
      const b = mix(sample(vec2(lo.x, hi.y)), sample(hi), right.x)
      return mix(mix(a, b, right.y), 1, fade)
    }
  }

  update(sun: T.Vector3, pos: T.Vector3, cam: T.Camera, quality: number, light: number, storm: number) {
    const { shadow, target, position } = this.key
    const { camera } = shadow
    const { size, x, y } = profiles[Math.max(0, quality - 1)]
    const dx = (2 * x) / size
    const dy = (2 * y) / size
    if (quality > 0 && this.profile !== quality) {
      this.profile = quality
      this.size.value = this.map.size = size
      shadow.normalBias = 0.62 * dy
      shadow.bias = (-0.22 * dx) / (2 * (distance - 10))
      Object.assign(camera, { left: -x, right: x, top: y, bottom: -y, near: 10, far: 2 * distance - 10 })
      camera.updateProjectionMatrix()
    }

    // Free camera can leave the dragon behind. Keep a distant subject
    // centred if it is in view, otherwise favour the camera's foreground.
    this.focus.subVectors(pos, cam.position)
    const range = this.focus.length()
    const forward = this.up.set(0, 0, -1).applyQuaternion(cam.quaternion)
    const away = smooth(45, 145, range) * (1 - smooth(0.72, 0.98, this.focus.dot(forward) / Math.max(range, 1)))
    this.focus
      .copy(cam.position)
      .addScaledVector(forward, 38)
      .lerp(pos, 1 - away)
    const ground = this.land.floor(this.focus.x, this.focus.z)
    this.focus.y -= Math.min(y * 0.36, Math.max(0, this.focus.y - ground) * 0.4)

    // Snap translation along both texel axes relative to the last target.
    // This lets the sun rotate around the local grid, even kilometres
    // from the world origin. Move the light along with the snapped target.
    this.right.set(sun.z, 0, -sun.x).normalize()
    this.up.crossVectors(sun, this.right)
    const u = this.focus.dot(this.right) - target.position.dot(this.right)
    const v = this.focus.dot(this.up) - target.position.dot(this.up)
    target.position
      .copy(this.focus)
      .addScaledVector(this.right, Math.round(u / dx) * dx - u)
      .addScaledVector(this.up, Math.round(v / dy) * dy - v)
    position.copy(target.position).addScaledVector(sun, distance)

    const viewDistance = Math.max(cam.position.y - 2300, this.focus.distanceTo(cam.position))
    const visible = quality > 0 ? 1 - smooth(750, 1400, viewDistance) : 0
    shadow.intensity = visible * (0.42 + 0.54 * light) * (1 - 0.23 * storm)
    shadow.autoUpdate = visible > 0
    if (!shadow.autoUpdate) shadow.needsUpdate = false
  }
}
