import * as T from 'three/webgpu'
import {
  Break,
  Discard,
  Fn,
  If,
  Loop,
  cameraPosition,
  float,
  frontFacing,
  mix,
  modelPosition,
  modelWorldMatrixInverse,
  positionGeometry,
  screenCoordinate,
  smoothstep,
  texture3D,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { curlField, marchSamples } from './flow'

// The proxy encloses the volume but contributes no colour of its own.
// Local z follows the breath, or points up for a free-standing flame.
function envelope(near: number, far: number) {
  const box = new T.BoxGeometry(2, 2, 1).translate(0, 0, 0.5)
  const p = box.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const scale = p.getZ(i) > 0.5 ? far : near
    p.setXY(i, p.getX(i) * scale, p.getY(i) * scale)
  }
  return box
}

/** One shared program and texture for all nearby oil fires, a second for breath. */
export class FireVolume {
  readonly material: T.MeshBasicNodeMaterial
  readonly geometry: T.BoxGeometry
  private readonly clock = uniform(0)
  private readonly samples = uniform(24)
  readonly drift = uniform(new T.Vector2())
  readonly nozzle = uniform(0.04)
  readonly ionLength = uniform(0.15)
  readonly width = uniform(0.96)
  readonly aspect = uniform(14)
  readonly ice = uniform(0)
  readonly power = uniform(0)
  readonly release = uniform(0)
  readonly impact = uniform(0)
  constructor(private column = false) {
    const field = curlField()
    const near = column ? 1.46 : 0.3
    const far = column ? 1.46 : 1.7
    const slope = far - near
    this.geometry = envelope(near, far)
    const mat = new T.MeshBasicNodeMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      fog: false,
    })
    mat.forceSinglePass = true
    mat.name = column ? 'Khazri • oil plume' : 'Ignis • advected breath'
    mat.fragmentNode = Fn(() => {
      const localEye = varying(vec3(modelWorldMatrixInverse.mul(vec4(cameraPosition, 1))))
      const surface = varying(positionGeometry)
      const axis = surface.sub(localEye).normalize().toVar()
      const inside = localEye.z
        .greaterThanEqual(0)
        .and(localEye.z.lessThanEqual(1))
        .and(localEye.x.abs().max(localEye.y.abs()).lessThanEqual(localEye.z.mul(slope).add(near)))
      // Follow the entry face. Walk from the eye instead in close photo views.
      If(inside.select(frontFacing, frontFacing.not()), () => {
        Discard()
      })
      const start = inside.select(localEye, surface).toVar()
      // Intersect the ray with all six half-spaces of the tapered volume.
      // Negative denominators are incoming planes, so they cannot be the exit.
      const edge = start.z.mul(slope).add(near)
      const growth = axis.z.mul(slope)
      const pos = vec3(vec2(edge).sub(start.xy), start.z.oneMinus())
        .max(0.00001)
        .div(vec3(axis.xy.sub(growth), axis.z).max(0.0000001))
      const neg = vec3(vec2(edge).add(start.xy), start.z)
        .max(0.00001)
        .div(vec3(axis.xy.negate().sub(growth), axis.z.negate()).max(0.0000001))
      const distance = pos.min(neg).toVar()
      const span = distance.x.min(distance.y).min(distance.z).min(5).toVar()
      const step = span.div(this.samples)
      const stride = axis.mul(step).toVar()
      const ds = vec3(stride.xy, stride.z.mul(this.aspect)).length().toVar()
      // Small, stationary jitter breaks quantisation in low sample-count modes.
      const jitter = screenCoordinate.xy.dot(vec2(12.9898, 78.233)).sin().mul(43758.5453).fract()
      const at = start.add(stride.mul(jitter.mul(0.09).add(0.455))).toVar()
      const transmitted = float(1).toVar()
      const light = vec3(0).toVar()
      const seed = column ? modelPosition.x.mul(0.113).add(modelPosition.z.mul(0.041)).fract() : float(0)
      const time = this.clock
        .mul(column ? 0.56 : 1.64)
        .add(seed)
        .toVar()
      const repeat = column ? float(0.73) : this.aspect.mul(0.105).clamp(0.83, 3.15)
      const acceleration = this.power.mul(0.45).add(1)
      const phase = time.mul(acceleration)
      Loop({ type: 'float', start: 0, end: this.samples }, () => {
        const u = at.z.clamp().toVar()
        const axial = u.mul(repeat).sub(phase)
        const swell = axial.mul(14.9).sin().mul(0.12).add(axial.mul(29).cos().mul(0.066)).add(1)
        const r = column ? u.mul(-0.56).add(0.83) : this.nozzle.add(this.width.mul(u.pow(0.76)).mul(swell))
        const bend = column ? u.mul(u) : u.mul(u.oneMinus()).mul(4)
        const radial = at.xy.sub(this.drift.mul(bend)).div(r.max(0.025)).toVar()
        const twist = vec2(axial.mul(9).sin(), axial.mul(12).add(seed).cos()).mul(column ? 0.19 : 0.177)
        const p = radial.sub(twist)
        const q = vec3(p.mul(column ? 0.33 : 0.24).add(seed), axial)
        // Trace characteristics backwards with a midpoint sample of the
        // divergence-free velocity texture. The fine field lags the bulk gas.
        const velocity = texture3D(field, q).level(float(0)).rg.sub(0.5)
        const midpoint = q.sub(vec3(velocity.mul(0.128), 0.036))
        const flow = texture3D(field, midpoint).level(float(0)).toVar()
        const source = q.sub(vec3(flow.rg.sub(0.5).mul(0.256), 0.072))
        const fuel = texture3D(field, source).level(float(0)).toVar()
        const detail = texture3D(field, source.mul(2.47).add(vec3(0.2, 0.1, phase.mul(0.18)))).level(float(0))
        const eddy = fuel.b
          .sub(0.5)
          .mul(0.89)
          .add(fuel.a.sub(0.5).mul(0.39))
          .add(detail.b.sub(0.5).mul(0.28))
          .add(flow.b.sub(0.5).mul(0.19))
          .toVar()
        const radius = p.sub(flow.rg.sub(0.5).mul(0.56)).length().toVar()
        const edgeNoise = eddy.mul(radius.mul(0.61).add(0.57))
        const cooling = column ? u.pow(2).mul(0.83) : u.mul(0.12)
        const gas = radius.mul(-0.95).add(0.99).add(edgeNoise).sub(cooling).toVar()
        const bound = smoothstep(0.76, 1, at.xy.length().div(u.mul(slope).add(near))).oneMinus()
        const front = column
          ? smoothstep(0.62, 1, u).oneMinus()
          : smoothstep(this.impact.mul(0.17).add(0.754), 1, u).oneMinus()
        const shed = this.release.mul(1.22).sub(u)
        const alive = column ? front : front.mul(smoothstep(0, 0.22, shed).oneMinus())
        const density = smoothstep(-0.06, 0.52, gas).mul(alive).mul(bound)
        const depth = density
          .mul(ds)
          .div(r.max(0.065))
          .mul(column ? 3.65 : 2.85)
        const alpha = depth.negate().exp().oneMinus().toVar()
        const heat = gas
          .mul(0.86)
          .add(eddy.mul(0.25))
          .sub(u.mul(column ? 0.29 : 0.175))
          .sub(this.release.mul(0.45))
          .toVar()
        // A cool soot rim, red-orange tongues, yellow fuel, and the short
        // white-blue throat are integrated front to back in linear HDR.
        const soot = vec3(0.023, 0.014, 0.011)
        const red = mix(soot, vec3(1.27, 0.019, 0.002), smoothstep(0.004, 0.187, heat))
        const gold = mix(red, vec3(4.16, 1.18, 0.019), smoothstep(0.235, 0.6, heat))
        const bright = mix(gold, vec3(5.35, 3.33, 0.82), smoothstep(0.62, 0.91, heat))
        const throat = smoothstep(-0.015, 0.21, heat).mul(smoothstep(0.21, 1, u.div(this.ionLength)).oneMinus())
        const ionised = mix(vec3(0.055, 0.65, 3.44), vec3(1.53, 3.82, 7.35), smoothstep(0.29, 0.8, heat))
        // Pass through a white-hot transition rather than mixing blue and
        // orange into a purple band at the edge of the plasma.
        const plasma = mix(bright, mix(vec3(4.06, 2.94, 1.49), ionised, smoothstep(0.42, 0.92, throat)), throat)
        const vapour = mix(vec3(0.043, 0.11, 0.63), vec3(0.11, 1.18, 3.18), smoothstep(0.01, 0.41, heat))
        const frost = mix(vapour, vec3(2.31, 4.6, 5.35), smoothstep(0.42, 0.75, heat))
        const emission = column ? bright : mix(plasma, frost, this.ice).mul(this.power.mul(0.28).add(1))
        light.addAssign(emission.mul(alpha).mul(transmitted))
        transmitted.mulAssign(alpha.oneMinus())
        If(transmitted.lessThan(0.019), () => {
          Break()
        })
        at.addAssign(stride)
      })
      const alpha = transmitted.oneMinus()
      return vec4(light.div(alpha.max(0.001)), alpha)
    })()
    this.material = mat
  }

  mesh() {
    const mesh = new T.Mesh(this.geometry, this.material)
    mesh.visible = false
    mesh.name = this.column ? 'FX · oil volume' : 'FX · dragon breath'
    mesh.renderOrder = this.column ? 6.1 : 7.6
    mesh.frustumCulled = false
    return mesh
  }

  update(time: number, quality: number) {
    this.clock.value = time
    this.samples.value = this.column ? Math.floor(marchSamples[quality] * 0.86) : marchSamples[quality]
  }
}
