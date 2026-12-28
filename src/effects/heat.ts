import * as T from 'three/webgpu'
import { dot, float, length, mix, smoothstep, uniform, uv, vec2, sin, cos, Fn, If } from 'three/tsl'
import type { Breath } from '../effects-api'
import { jetRadius, jetSpan } from './flow'
import { clamp } from '../land'

// Distort only the opaque world *behind* the hot boundary. Silhouettes nearer than
// the jet (including the mounted rider and the near wing) are protected by scene depth.
export class HeatRefraction {
  private start = uniform(new T.Vector4(0, 0, 1, 0.01))
  private end = uniform(new T.Vector4(0, 0, 1, 0.01))
  private pulse = uniform(0)
  private clock = uniform(0)
  private ratio = uniform(1)
  private view = new T.Vector3()
  private ndc = new T.Vector3()
  private current = 0
  constructor(private camera: T.Camera) {}

  coordinates(viewDepth: T.Node<'float'>) {
    return Fn(() => {
      const out = uv().toVar()
      If(this.pulse.greaterThan(0.001), () => {
        const aspect = vec2(this.ratio, 1)
        const st = uv().mul(aspect)
        const axis = this.end.xy.sub(this.start.xy)
        const rel = st.sub(this.start.xy)
        const k = dot(rel, axis).div(dot(axis, axis).max(0.0000001)).clamp(0, 1)
        const delta = rel.sub(axis.mul(k))
        const radius = mix(this.start.w, this.end.w, k).add(k.mul(k.oneMinus()).mul(0.032))
        const radial = length(delta).div(radius)
        const hot = smoothstep(0.04, 0.7, radial).mul(smoothstep(0.9, 1.91, radial).oneMinus())
        const level = mix(this.start.z.reciprocal(), this.end.z.reciprocal(), k).max(0.00001).reciprocal()
        const behind = smoothstep(0.78, 1.02, viewDepth.div(level))
        const p = st.mul(150).add(vec2(this.clock.mul(1.7), this.clock.mul(15.7)))
        const curl = sin(p.y.add(cos(p.x.mul(0.91)).mul(1.88)).add(k.mul(5)))
        const fresnel = cos(
          p.x
            .mul(0.78)
            .add(sin(p.y.mul(0.74)).mul(1.3))
            .sub(this.clock.mul(6)),
        )
        const flicker = sin(p.x.mul(2.23).add(p.y.mul(1.89)).sub(this.clock.mul(14)))
        const shift = vec2(curl.add(flicker.mul(0.32)), fresnel.sub(flicker.mul(0.24)).mul(0.83))
        const strength = hot.mul(behind).mul(this.pulse).mul(float(0.0038))
        out.addAssign(shift.mul(strength).div(aspect))
      })
      return out.clamp(0.0001, 0.9999)
    })()
  }

  private project(point: T.Vector3, radius: number, target: T.Vector4) {
    this.view.copy(point).applyMatrix4(this.camera.matrixWorldInverse)
    if (this.view.z > -0.2) return false
    const scale = this.camera.projectionMatrix.elements[5] / (-2 * this.view.z)
    this.ndc.copy(this.view).applyMatrix4(this.camera.projectionMatrix)
    target.set(
      (this.ndc.x * 0.5 + 0.5) * this.ratio.value,
      0.5 - this.ndc.y * 0.5,
      -this.view.z,
      clamp(radius * scale, 0.008, 0.224),
    )
    return true
  }

  update(time: number, dt: number, beam: Breath | null, enabled: boolean) {
    this.clock.value = time
    this.ratio.value = this.camera.projectionMatrix.elements[5] / this.camera.projectionMatrix.elements[0]
    if (!enabled || beam?.ice) {
      this.current = 0
    } else if (beam) {
      const len = beam.to.distanceTo(beam.from)
      const wide = jetRadius(jetSpan(len, beam.power), 1)
      const visible =
        this.project(beam.from, 0.72, this.start.value) && this.project(beam.to, wide * 1.35, this.end.value)
      this.current = visible ? Math.min(1, this.current + dt * 10) : 0
    } else this.current *= Math.exp(-14 * dt)
    this.pulse.value = this.current
  }
}
