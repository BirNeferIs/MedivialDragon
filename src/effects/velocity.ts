import * as T from 'three/webgpu'
import { Fn, If, dot, float, mix, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl'
import { clamp, smooth } from '../land'

/** Short forward exposure in the existing HDR pass. No frame history or extra render target. */
export class FlightMotion {
  readonly shutter = uniform(new T.Vector4(0, 0, 1, 1))
  readonly down = uniform(new T.Vector3())
  readonly focus = uniform(new T.Vector4())

  constructor(private readonly camera: T.Camera) {}

  update(speed: number, bank: number, enabled: boolean, dragon?: T.Vector3) {
    const lens = this.shutter.value
    const rush = enabled ? smooth(62, 100, speed) : 0
    if (rush < 0.01) {
      lens.x = 0
      return
    }
    const projection = this.camera.projectionMatrix.elements
    const axes = this.camera.matrixWorld.elements
    // Half the distance flown during a short exposure, in metres.
    lens.set(
      (rush * Math.min(speed, 122)) / 170,
      clamp(bank, -0.8, 0.8) * 0.14,
      2 / projection[0],
      -2 / projection[5],
    )
    this.down.value.set(-axes[1], -axes[5], -axes[9])
    const center = this.focus.value
    if (dragon) {
      center.set(dragon.x, dragon.y, dragon.z, 1).applyMatrix4(this.camera.matrixWorldInverse)
      center.w = 17 ** 2 // The animated dragon's bounding sphere, including the wingtips.
    } else center.set(0, 0, 0, 52 ** 2)
  }

  sample(world: T.PassNode, position: T.Node<'vec2'>) {
    const color = world.getTextureNode('output')
    const depth = world.getTextureNode('depth')
    const distance = world.getViewZNode().negate()
    return Fn(() => {
      const base = color.sample(position)
      const result = base.toVar()
      const lens = this.shutter
      If(lens.x.greaterThan(0), () => {
        const offset = uv().sub(0.5)
        const ray = vec3(offset.mul(lens.zw), -1)
        // Test the actual horizon, so climbs and banking cannot smear the skyline.
        const slope = dot(ray, this.down)
        const side = offset.x.abs()
        If(side.greaterThan(0.25).and(slope.greaterThan(0.035)), () => {
          const delta = ray.mul(distance).sub(this.focus.xyz)
          const clear = smoothstep(this.focus.w, this.focus.w.mul(1.55), dot(delta, delta))
          const edge = smoothstep(0.25, 0.49, side).mul(smoothstep(0.035, 0.38, slope))
          const exposure = edge
            .mul(clear)
            .mul(smoothstep(95, 265, distance).oneMinus())
            .mul(lens.x)
          If(exposure.greaterThan(0.008), () => {
            const direction = offset.add(vec2(lens.y, 0.12))
            const span = direction.mul(exposure.div(distance.max(56)))
            // Reject depth breaks across wing edges. Sampling around the heat-warped
            // coordinate keeps refraction intact while the dragon breathes in flight.
            const tolerance = depth.r.oneMinus().mul(0.12)
            const tap = (step: number) => {
              const at = position.add(span.mul(step))
              const dz = depth.sample(at).level(float(0)).r.sub(depth.r).abs()
              const weight = smoothstep(tolerance, tolerance.mul(2), dz).oneMinus()
              return mix(base, color.sample(at).level(float(0)), weight)
            }
            const inner = tap(-0.45).add(tap(0.45)).mul(0.21)
            const outer = tap(-1).add(tap(1)).mul(0.11)
            result.assign(base.mul(0.36).add(inner).add(outer))
          })
        })
      })
      return result
    })()
  }
}
