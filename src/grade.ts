import * as T from 'three/webgpu'
import { mix, pass, texture3D, uniform, vec3, vec4 } from 'three/tsl'
import { radiance } from './effects/radiance'
import { gainUnit, gradeSize, gradeTextures } from './grading'
import { solarArc } from './sky-panorama'
import { HeatRefraction } from './effects/heat'
import { FlightMotion } from './effects/velocity'

export class Look {
  private day = uniform(1)
  private gold = uniform(0)
  private ice = uniform(0)
  readonly heat: HeatRefraction
  readonly motion: FlightMotion
  readonly world: ReturnType<typeof pass>
  readonly simple: T.RenderPipeline
  readonly pipeline: T.RenderPipeline
  constructor(renderer: T.WebGPURenderer, scene: T.Scene, camera: T.Camera) {
    const world = pass(scene, camera)
    this.world = world
    const color = world.getTextureNode('output')
    // Low and Medium need only the output transform. Reusing the scene pass
    // keeps a single multisampled HDR buffer and one set of scene pipelines.
    this.simple = new T.RenderPipeline(renderer, color)
    this.heat = new HeatRefraction(camera)
    const position = this.heat.coordinates(world.getViewZNode().negate())
    this.motion = new FlightMotion(camera)
    const refracted = this.motion.sample(world, position)
    const hdr = radiance(color, refracted)
    const coord = hdr
      .sqrt()
      .mul((gradeSize - 1) / (2 * gradeSize))
      .add(0.5 / gradeSize)
    const [sunset, night, frost] = gradeTextures().map(lut => texture3D(lut, coord))
    const daylight = vec3(sunset.a, night.a, frost.a)
    const sunlight = mix(daylight, sunset.rgb, this.gold)
    const gain = mix(mix(night.rgb, sunlight, this.day), frost.rgb, this.ice).mul(255 / gainUnit)
    const graded = hdr.mul(gain)
    // Compensate the ACES input matrix's red contribution to green and blue
    // so a compressed ember keeps its yellow core instead of shifting scarlet.
    const spill = hdr.r
      .sub(graded.r)
      .max(0)
      .mul(vec3(0, 0.082, 0.021))
    this.pipeline = new T.RenderPipeline(renderer, vec4(graded.add(spill), 1))
  }
  update(daylight: number, ice: boolean, dt: number, solarTime = 0) {
    this.day.value = daylight
    this.gold.value = solarArc(solarTime).gold
    const blend = ice ? 0.82 : 0
    this.ice.value = dt ? T.MathUtils.damp(this.ice.value, blend, 3, dt) : blend
  }
}
