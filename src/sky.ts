import { CloudBank } from './clouds'
import { aerialPerspective, airColumn } from './aerial'
import * as T from 'three/webgpu'
import {
  cameraPosition,
  dot,
  float,
  mix,
  normalize,
  pmremTexture,
  positionWorld,
  renderGroup,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'
import { noise, smooth, clamp, type Heightfield } from './land'
import { radius, scaleX, scaleZ, skyField, skyPanorama, solarArc } from './sky-panorama'
import { SandDrift } from './sky-dust'
import { SunShadow } from './shadow'

const steamTint = new T.Color(0xc8d3d4)

function deckUV(dir: T.Node<'vec3'>, clock: T.Node<'float'>) {
  const height = dir.y.max(0).mul(radius)
  const path = height
    .mul(height)
    .add(2 * radius + 1)
    .sqrt()
    .sub(height)
  return dir.xz
    .mul(path)
    .mul(vec2(scaleX, scaleZ))
    .add(vec2(clock.mul(0.0011), 0))
}

export function softMap(cloud = false) {
  const n = 128,
    data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) / n) * 2 - 1,
      z = (Math.floor(i / n) / n) * 2 - 1,
      r = Math.hypot(x, z)
    const f = cloud
      ? noise(x * 3, z * 4) * 0.25 + noise(x * 12, z * 12) * 0.08 + noise(x * 23, z * 21) * 0.04
      : 0
    const a = smooth(1, 0.04, r) * (1 + f * 2.6)
    data.set([255, 255, 255, clamp(a) * 255], 4 * i)
  }
  const t = new T.DataTexture(data, n, n)
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
export class Atmosphere {
  private bank: CloudBank
  private dome: T.Mesh
  // Static masonry may skip per-object uniform uploads. The shared render
  // group still follows time of day, weather and altitude on every draw.
  private sunDir = uniform(new T.Vector3(0.31, 0.18, -0.89).normalize()).setGroup(renderGroup)
  private horizon = uniform(new T.Color()).setGroup(renderGroup)
  private indirect = uniform(new T.Color()).setGroup(renderGroup)
  private sunlight = uniform(new T.Color()).setGroup(renderGroup)
  private column = uniform(new T.Vector4(0, 0, 0, 0)).setGroup(renderGroup)
  private zenith = uniform(new T.Color()).setGroup(renderGroup)
  private shade = uniform(new T.Color())
  private lining = uniform(new T.Color())
  private gold = uniform(0)
  private day = uniform(1)
  private clock = uniform(0)
  private key = new T.DirectionalLight()
  private readonly shadows: SunShadow
  private fill = new T.HemisphereLight(0xc2d4ff, 0x93796e)
  private ambient = new T.Color(0xf6ba82)
  private drift: SandDrift
  constructor(
    private readonly scene: T.Scene,
    land: Heightfield,
  ) {
    const map = skyField()
    // Three builds the specular mip chain once. Rotate/tint that same probe
    // throughout the day without a second scene capture or a PMREM rebuild.
    scene.environmentNode = pmremTexture(skyPanorama(map)).mul(this.indirect)
    const mat = new T.MeshBasicNodeMaterial({ side: T.BackSide, fog: false, depthWrite: false })
    const dir = normalize(positionWorld.sub(cameraPosition))
    const angle = dir.y.max(0.0)
    const shine = dot(dir, this.sunDir).clamp()
    const low = smoothstep(0, 0.49, angle).pow(0.33).oneMinus()
    const sky = mix(this.zenith, this.horizon, low)
    const glow = this.sunlight.mul(shine.pow(20).mul(low.mul(0.62).add(0.075)).add(shine.pow(174).mul(0.49)))
    // The sea rolls off specular highlights above 1. Keep the incident
    // horizon within that range and share the angular radiance with fog.
    const shoulder = smoothstep(0, 0.11, angle).oneMinus()
    const aureole = glow.div(glow.r.mul(shoulder).mul(1.19).add(1))
    scene.fogNode = aerialPerspective(this.column, this.horizon.rgb, aureole, sky)

    // Project onto a curved shell so the deck recedes towards the sea
    // without the infinite stretching or tiling of a horizontal plane.
    const uv = deckUV(dir, this.clock)
    const broad = texture(map, uv)
    const fine = texture(map, uv.mul(3.37).add(vec2(0, this.clock.mul(0.0018))))
    const density = broad.r.mul(0.74).add(fine.r.mul(0.19)).add(fine.g.mul(0.07))
    const silhouette = smoothstep(0.49, 0.69, density)
    const clear = smoothstep(0.018, 0.11, angle)
    const cover = silhouette.mul(clear).mul(0.93)
    const sunward = texture(map, uv.add(this.sunDir.xz.mul(0.025))).r
    const lit = broad.r.sub(sunward).mul(1.3).add(density.oneMinus().mul(1.24)).clamp()
    const edge = this.sunlight.mul(silhouette.oneMinus()).mul(shine.pow(4)).mul(0.74)
    const cloud = mix(this.shade, this.lining, lit).add(aureole.mul(0.35)).add(edge)

    // Estimate shafts through openings in the moving deck. Work in sky
    // directions, so turning the camera never moves the sun's shadow.
    const radial = dir.sub(this.sunDir.mul(shine))
    const tangent = radial.div(radial.length().max(0.035))
    let gaps: T.Node<'float'> = float(0)
    for (const offset of [0.048, 0.088, 0.134, 0.188]) {
      const ray = normalize(this.sunDir.add(tangent.mul(offset)))
      const mask = texture(map, deckUV(ray, this.clock)).level(float(1.15)).r
      const opening = smoothstep(0.42, 0.62, mask).oneMinus()
      gaps = gaps.add(opening.mul(smoothstep(offset * 0.5, offset * 1.4, radial.length())))
    }
    const shafts = this.sunlight.mul(gaps).mul(shine.pow(9)).mul(clear).mul(0.051)

    // Equal angular disc in all camera modes. A smooth limb and bounded
    // radiance preserve the solar colour under ACES and the bloom pass.
    const disc = smoothstep(0.99968, 0.999765, shine)
    const moon = vec3(0.46, 0.7, 1.1).mul(broad.g.mul(0.68).add(0.62))
    const sun = mix(vec3(3.05, 2.35, 1.45), vec3(2.73, 1.02, 0.12), this.gold)
    const starMap = texture(map, dir.xz.div(angle.add(1)).mul(2.4))
    const stars = starMap.b.mul(clear).mul(this.day.oneMinus().pow(3)).mul(1.13)
    const air = sky
      .add(aureole)
      .add(shafts)
      .add(stars)
      .add(mix(moon, sun, this.day).mul(disc))
    mat.colorNode = mix(air, cloud, cover)
    this.dome = new T.Mesh(new T.SphereGeometry(14600, 48, 24), mat)
    this.dome.name = 'Xəzər · gün və ay'
    this.dome.frustumCulled = false
    this.dome.renderOrder = -10
    this.bank = new CloudBank(this.sunDir, this.shade.rgb, this.lining.rgb, this.sunlight.rgb, this.horizon.rgb)
    this.drift = new SandDrift(land, softMap(true))
    scene.add(this.drift.mesh)
    this.shadows = new SunShadow(this.key, land)
    scene.add(this.bank.mesh, this.dome, this.key, this.key.target, this.fill)
  }
  update(
    t: number,
    light: number,
    cam: T.Camera,
    pos: T.Vector3,
    storm: number,
    steam: number,
    quality: number,
    solarTime: number,
  ) {
    const y = cam.position.y
    this.bank.update(t, y, quality)
    this.drift.update(t, pos, cam.position, storm, this.ambient, light, quality)
    const { azimuth, elevation, gold, twilight } = solarArc(solarTime)
    const ring = Math.cos(elevation)
    this.sunDir.value.set(Math.sin(azimuth) * ring, Math.sin(elevation), -Math.cos(azimuth) * ring)
    this.scene.environmentRotation.y = -azimuth
    const daylight = light * (1 - 0.57 * twilight)
    const amber = gold * daylight
    const clear = 1 - storm * 0.2
    this.clock.value = t
    this.day.value = light
    this.gold.value = gold
    this.horizon.value.setRGB(
      0.019 + daylight * 0.31 + amber * 0.056,
      0.037 + daylight * 0.44 - amber * 0.075,
      0.086 + daylight * 0.53 - amber * 0.161,
    )
    this.zenith.value.setRGB(
      0.0016 + daylight * 0.016,
      0.005 + daylight * 0.119 - amber * 0.059,
      0.019 + daylight * 0.36 - amber * 0.158,
    )
    this.sunlight.value
      .setRGB(
        0.034 + light * 0.82 + amber * 0.64,
        0.082 + light * 0.68 - amber * 0.33,
        0.18 + light * 0.37 - amber * 0.51,
      )
      .multiplyScalar(clear)
    this.shade.value.setRGB(0.006 + 0.089 * daylight, 0.012 + 0.135 * daylight, 0.031 + 0.21 * daylight)
    this.lining.value.setRGB(
      0.055 + 0.72 * daylight + amber * 0.16,
      0.092 + 0.69 * daylight - amber * 0.33,
      0.169 + 0.61 * daylight - amber * 0.54,
    )
    this.indirect.value.setRGB(
      0.108 + 0.807 * daylight + amber * 0.13,
      0.135 + 0.709 * daylight,
      0.178 + 0.61 * daylight,
    )
    this.dome.position.copy(cam.position)
    const column = airColumn(this.column.value, y, storm, steam)
    this.horizon.value.lerp(this.ambient, column.z * 0.18 * light).lerp(steamTint, column.w)
    this.shadows.update(this.sunDir.value, pos, cam, quality, light, storm)
    this.key.color.setRGB(
      0.29 + 0.71 * light,
      0.58 + 0.34 * light - gold * light * 0.31,
      1 - (0.18 + 0.59 * gold) * light,
    )
    this.key.intensity = (0.64 + 2.58 * daylight + amber * 1.34) * clear
    this.fill.intensity = 0.21 + 0.63 * daylight
  }
}
