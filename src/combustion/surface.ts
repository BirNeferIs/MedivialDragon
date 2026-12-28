import * as T from 'three/webgpu'
import {
  float,
  materialColor,
  mix,
  normalWorldGeometry,
  positionWorld,
  reference,
  smoothstep,
  step,
  texture,
  uv,
  vec3,
} from 'three/tsl'
import { masonryMaterial } from '../architecture/atlas'
import { clamp, noise, smooth } from '../land'

// Three spatial scales of pitted charcoal in R. The green channel holds a
// narrow fissure network and blue breaks the hot front into uneven tongues.
function carbonTexture() {
  const n = 256
  const data = new Uint8Array(n * n * 4)
  // Periodic crossfade prevents a seam on long curtain walls.
  const tile = (u: number, v: number, scale: number) => {
    const x = u * scale,
      z = v * scale
    return (
      ((1 - u) * noise(x, z) + u * noise(x - scale, z)) * (1 - v) +
      ((1 - u) * noise(x, z - scale) + u * noise(x - scale, z - scale)) * v
    )
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n
      const a = tile(u, v, 5),
        b = tile(u, v, 17),
        c = tile(u, v, 48),
        d = tile(u, v, 93)
      const seam = Math.min(Math.abs(b + c * 0.24 + d * 0.09), Math.abs(c + d * 0.13) * 1.48)
      const k = (j * n + i) * 4
      data[k] = clamp(0.5 + a * 0.41 + b * 0.23 + c * 0.13 + d * 0.06) * 255
      data[k + 1] = smooth(0.115, 0.014, seam) * 255
      data[k + 2] = clamp(0.5 + a * 0.18 + b * 0.27 + c * 0.38 + d * 0.23) * 255
      data[k + 3] = 255
    }
  }
  const tex = new T.DataTexture(data, n, n)
  tex.name = 'Köz · kömür və çatlar'
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}

let coating: T.MeshStandardNodeMaterial | undefined

// One compiled program for every structure and detail tier. The references
// read a different source and heat per draw, never mutating the shared atlas.
export function charcoal() {
  if (coating) return coating
  const stone = masonryMaterial(true)
  const m = new T.MeshStandardNodeMaterial({
    name: 'Köz · Xəzri boyunca yayılan alov',
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 0.95,
    map: stone.map,
    bumpMap: stone.bumpMap,
    bumpScale: 0.36,
  })
  const source = reference('userData.burnOrigin', 'vec4', null)
  const level = reference('userData.burnLevel', 'vec2', null)
  const tex = carbonTexture()
  const p = positionWorld.mul(0.134)
  const weights = normalWorldGeometry.mul(normalWorldGeometry)
  const field = texture(tex, p.zy)
    .rgb.mul(weights.x)
    .add(texture(tex, p.xz).rgb.mul(weights.y))
    .add(texture(tex, p.xy).rgb.mul(weights.z))
  const delta = positionWorld.sub(source.xyz)
  // +Z is south. The north wind pushes the front downwind and convection
  // carries it up the facade more quickly than it can creep to the ground.
  const dist = delta.length().sub(delta.z.mul(0.31)).sub(delta.y.mul(0.17))
  const front = source.w.sub(dist).add(field.r.sub(0.5).mul(3.7)).add(field.b.sub(0.5).mul(0.72))
  const burnt = smoothstep(-0.35, 0.41, front)
  const edge = float(1).sub(smoothstep(0.025, 0.43, front.abs()))
  const wood = step(0.75, uv().x).mul(step(0.75, uv().y))
  const fabric = step(0.25, uv().x)
    .mul(float(1).sub(step(0.5, uv().x)))
    .mul(float(1).sub(step(0.25, uv().y)))
  const tinder = wood.add(fabric)
  // The atlas packs 64 staggered courses into the 3072px limestone region.
  const joints = uv()
    .y.oneMinus()
    .mul(4096 / 48)
    .fract()
    .sub(0.5)
    .abs()
  const mortar = smoothstep(0.427, 0.5, joints).mul(step(0.25, uv().y)).mul(uv().x.lessThan(0.75).select(1, 0))
  // Exposed oak and woven fabric stay incandescent. The stone itself
  // retains its texture under soot, with embers in scattered cracks only.
  const warm = smoothstep(0.43, 0.73, field.r.add(field.b.mul(0.14)))
  const crack = field.g
    .pow(1.6)
    .mul(0.11)
    .add(mortar.mul(0.041))
    .mul(warm)
    .add(tinder.mul(field.g.mul(0.76).add(0.073)))
  const incandescent = crack.mul(burnt).mul(level.x).add(edge.mul(0.33)).mul(field.b.mul(1.28).add(0.14))
  const black = vec3(0.018, 0.0125, 0.011).mul(field.r.mul(1.32).add(0.53))
  m.colorNode = mix(materialColor, materialColor.mul(field.b.mul(0.128).add(0.065)).add(black), burnt)
  m.emissiveNode = vec3(3.45, field.b.mul(0.46).add(0.057), 0.009).mul(incandescent).mul(level.y)
  coating = m
  return m
}

export class Scorch {
  // XYZ impact in world space, W advancing front in metres.
  readonly origin: T.Vector4
  readonly level = new T.Vector2(0, 1)
  private readonly previous = new Map<T.Mesh, T.Material | T.Material[]>()

  constructor(point: T.Vector3) {
    this.origin = new T.Vector4(point.x, point.y, point.z, 0.85)
  }

  coat(mesh: T.Mesh) {
    if (this.previous.has(mesh)) return
    this.previous.set(mesh, mesh.material)
    mesh.userData.burnOrigin = this.origin
    mesh.userData.burnLevel = this.level
    mesh.material = charcoal()
  }

  restore() {
    for (const [mesh, material] of this.previous) {
      mesh.material = material
      delete mesh.userData.burnOrigin
      delete mesh.userData.burnLevel
    }
    this.previous.clear()
  }
}
