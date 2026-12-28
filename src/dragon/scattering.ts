import * as T from 'three/webgpu'
import {
  attribute,
  diffuseColor,
  float,
  Fn,
  lightTargetDirection,
  normalView,
  normalWorld,
  positionViewDirection,
  positionWorld,
  reference,
  renderGroup,
  smoothstep,
  texture,
  uniform,
  uv,
  vec3,
} from 'three/tsl'

// Add a broad, forward-scattered lobe to the normal PBR response. The light
// is already coloured and shadowed by the atmosphere. The directional check
// runs at shader construction, outside the clustered point-light loop.
class ScatteringLighting extends T.PhysicalLightingModel {
  constructor(private readonly scatter: T.Node<'vec3'>) {
    super()
  }

  override direct(input: T.LightingModelDirectInput, builder: T.NodeBuilder) {
    super.direct(input, builder)
    if (!(input.lightNode instanceof T.DirectionalLightNode)) return
    const light = input.lightDirection as T.Node<'vec3'>
    const through = positionViewDirection.dot(light).negate().clamp()
    const wrap = normalView.dot(light).negate().add(0.32).clamp()
    const phase = through.mul(through).mul(wrap.mul(0.76).add(0.24))
    const radiance = input.lightColor as T.Node<'vec3'>
    const sum = input.reflectedLight.directDiffuse as T.Node<'vec3'>
    sum.addAssign(this.scatter.mul(phase).mul(radiance.mul(0.65).add(radiance.g.mul(0.35))))
  }
}

export class ScatteringMaterial extends T.MeshStandardNodeMaterial {
  readonly scatterNode: T.Node<'vec3'>

  constructor(layer: 'wing' | 'rival' | 'crystal', options: T.MeshStandardNodeMaterialParameters) {
    super({ vertexColors: true, ...options })
    const mask = layer === 'rival' ? attribute('membrane', 'float') : float(1)
    // Three offsets receivers towards the visible side. A very thin surface
    // seen against the sun would then shadow itself. Reverse that offset on
    // the unlit side, preserving shadows from the fingers and other objects.
    this.receivedShadowPositionNode = Fn(({ scene }) => {
      const sun = scene?.children.find(
        (o): o is T.DirectionalLight => o instanceof T.DirectionalLight && o.castShadow,
      )
      if (!sun) return positionWorld
      const bias = reference('normalBias', 'float', sun.shadow).setGroup(renderGroup)
      const back = smoothstep(-0.15, 0, normalView.dot(lightTargetDirection(sun))).oneMinus()
      const offset = bias
        .mul(layer === 'crystal' ? 4.2 : 2.85)
        .mul(back)
        .mul(mask)
      return positionWorld.sub(normalWorld.mul(offset))
    })()
    if (layer === 'crystal') {
      // Length along a swept shard and a grazing view both favour short
      // paths through ice. Keep the mineral grain and the darker roots.
      const edge = normalView.dot(positionViewDirection).abs().oneMinus()
      const thin = uv().y.clamp().mul(0.48).add(edge.mul(0.28)).add(0.09)
      this.scatterNode = diffuseColor.rgb.mul(thin).mul(vec3(0.34, 0.76, 1.02))
    } else {
      const tint = uniform(this.emissive).rgb
      // The emissive map's spare alpha stores transmittance. The network
      // and the scattered light therefore use the same filtered sample.
      const fibers = this.emissiveMap ? texture(this.emissiveMap) : null
      if (fibers) {
        this.emissiveNode = tint.mul(fibers.rgb).mul(reference('emissiveIntensity', 'float', this))
      }
      const strength = mask.mul(layer === 'rival' ? 0.22 : 0.31)
      this.scatterNode = tint.mul(fibers?.a ?? 1).mul(strength)
      this.forceSinglePass = true
    }
  }

  override setupLightingModel() {
    return new ScatteringLighting(this.scatterNode)
  }
}
