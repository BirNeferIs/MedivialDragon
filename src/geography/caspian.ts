import * as T from 'three/webgpu'
import {
  Fn,
  cameraPosition,
  mix,
  pmremTexture,
  positionWorld,
  smoothstep,
  texture,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { windAt } from '../flight'
import type { Heightfield } from '../land'
import { PlanarReflection } from './planar'
import { ripples } from './ripples'
import { seaLevel, shelfAt, shelfMap, swell, waveGrid } from './waves'

/**
 * Limit unresolved wave glints before atmospheric extinction. If the order
 * is reversed, the brightest GGX samples pierce even dense coastal haze
 * and leave a spurious second solar disc on the horizon.
 */
class SeaMaterial extends T.MeshStandardNodeMaterial {
  override setupOutput(builder: T.NodeBuilder, node: T.Node) {
    const rgba = node as T.Node<'vec4'>
    const peak = rgba.r.max(rgba.g).max(rgba.b)
    const range = cameraPosition.sub(positionWorld).length()
    const rolloff = mix(0.22, 0.84, smoothstep(280, 1260, range))
    const lit = vec4(rgba.rgb.div(peak.sub(1).max(0).mul(rolloff).add(1)), rgba.a)
    return super.setupOutput(builder, lit)
  }
}
export class Caspian {
  readonly waterTime = uniform(0)
  readonly mirror: PlanarReflection
  private readonly strength = uniform(0.86)
  private readonly grids: T.BufferGeometry[] = []
  readonly water: T.Mesh<T.BufferGeometry, T.MeshStandardNodeMaterial>

  constructor(land: Heightfield, grain: T.Texture) {
    this.mirror = new PlanarReflection(land)
    const water = new SeaMaterial()
    const bathymetry = shelfMap(land)
    const waves = swell(bathymetry, this.waterTime, this.strength)
    water.positionNode = waves.position
    const xz = positionWorld.xz
    const chart = shelfAt(bathymetry, xz)
    const ocean = smoothstep(0.06, 0.53, chart.b)
    const height = positionWorld.y.sub(seaLevel)
    const detail = ripples(xz, this.waterTime)
    const dist = smoothstep(100, 1750, cameraPosition.y)
    const large = texture(grain, xz.mul(vec2(0.00024, -0.00013))).a
    const ripple = detail.height.mul(ocean)

    // The advancing front follows depth contours towards land. Short broken
    // filaments remain in its wake, with sparse whitecaps on the highest swells.
    const eddy = texture(grain, xz.mul(0.057).sub(this.waterTime.mul(vec2(0.033, 0.076)))).r.sub(0.829)
    const chop = ripple.mul(0.64).add(eddy.mul(0.54))
    const bend = xz.dot(vec2(0.088, 0.155)).sin().mul(1.18)
    const breakPhase = chart.r.mul(43).add(this.waterTime.mul(2.4)).add(bend).add(ripple.mul(12))
    const wash = smoothstep(0.19, 0.39, chart.r.add(chop.mul(0.45))).oneMinus()
    const lace = smoothstep(-0.045, 0.06, chop.add(breakPhase.sin().mul(0.055)))
    const front = smoothstep(-0.033, 0.024, waves.slope.y).oneMinus()
    const crest = smoothstep(0.093, 0.168, height.add(chop.mul(0.47))).mul(front)
    const foam = wash.mul(lace.mul(0.79).add(0.17)).max(crest.mul(0.58)).mul(ocean)

    const depth = chart.g.mul(54 / 21).clamp()
    const shallow = mix(new T.Color(0x76bbc1), new T.Color(0x036477), depth)
    const deep = mix(new T.Color(0x03243c), new T.Color(0x084358), smoothstep(0.62, 1.11, large))
    const marine = mix(shallow, deep, smoothstep(0.17, 0.81, chart.g))
    const mineral = large.sub(0.829).mul(0.42)
    const rose = mix(new T.Color(0xf4c5b6), new T.Color(0xb34472), smoothstep(0.03, 0.64, depth.add(mineral)))
    const saltRim = smoothstep(0.19, 0.46, chart.r.add(mineral)).oneMinus()
    const brine = mix(rose, new T.Color(0xfff6ee), saltRim).mul(mineral.mul(2).add(1))
    const sea = mix(marine, brine, chart.a)
    // Add slopes in the same world-space basis as the displaced grid. The
    // inland basins receive only a faint breeze. Breaking waves scatter light.
    const wind = mix(0.085, this.strength, ocean).mul(dist.oneMinus())
    const slope = waves.slope.add(detail.slope.mul(wind))
    const normal = vec3(slope.x.negate(), 1, slope.y.negate()).normalize()
    water.normalNode = transformNormalToView(normal)
    const roughness = detail.variance.mul(1.14).min(0.145).add(0.126)
    water.roughnessNode = mix(0.37, roughness, ocean).add(foam.mul(0.42))

    // Schlick reflectance for air/water (IOR 1.333). Use the current horizon
    // for the sky reflection. The scene's shadowed key supplies the sun glints
    // through the material's GGX lobe, including when solar time is offset.
    const view = cameraPosition.sub(positionWorld).normalize()
    const incidence = normal.dot(view).clamp()
    const fresnel = mix(0.0204, 1, incidence.oneMinus().pow(5)).mul(foam.oneMinus())
    const elevation = normal.y.mul(incidence).mul(2).sub(view.y).max(0)
    const black = new T.Color(0)
    const horizon = uniform(new T.Color(0xf6ba82)).onRenderUpdate(({ scene }) =>
      scene?.environment || scene?.environmentNode ? black : scene?.fog?.color,
    )
    const overhead = vec3(0.025, 0.23, 0.53).mul(horizon.g)
    const reflection = mix(horizon, overhead, smoothstep(0, 0.53, elevation).sqrt())
    const planar = this.mirror.sample(water, normal)
    const reflected = mix(reflection.mul(0.72), planar.rgb.mul(0.91), planar.a)
    // Avoid a second copy of the sky from image-based lighting wherever
    // the planar camera already sees it. Preserve the distant PBR lighting.
    water.envNode = Fn(({ scene }) => {
      const sky = scene?.environmentNode ?? (scene?.environment && pmremTexture(scene.environment))
      return sky ? sky.mul(this.mirror.weight.oneMinus()) : vec3(0)
    })()
    // Attenuate the hemispherical fill in the mirror lobe. Direct lighting
    // still contributes moving highlights and foam still receives its fill.
    water.aoNode = this.mirror.weight.mul(fresnel).mul(0.77).oneMinus()
    const brightness = ripple.mul(1.27).add(height.mul(0.52)).add(1)
    water.colorNode = mix(sea.mul(brightness), new T.Color(0xe7fafe), foam).mul(fresnel.oneMinus())
    water.emissiveNode = sea.mul(dist.mul(0.3).add(0.035)).add(reflected.mul(fresnel))
    this.water = new T.Mesh(this.grid(2), water)
    this.water.name = 'Xəzər'
    this.water.position.y = seaLevel
    this.water.frustumCulled = false
    this.water.receiveShadow = true
  }

  private grid(level: number) {
    return (this.grids[level] ??= waveGrid(level))
  }

  reflect(renderer: T.WebGPURenderer, scene: T.Scene, cam: T.PerspectiveCamera, quality: number) {
    this.mirror.render(renderer, scene, cam, quality)
  }

  update(time: number, quality: number, eye: T.Vector3) {
    this.waterTime.value = time
    this.strength.value = 0.86 + 0.14 * windAt(time)
    const level = eye.y > 700 ? 0 : quality
    this.water.geometry = this.grid(level)
  }
}
