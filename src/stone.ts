import * as T from 'three/webgpu'
import {
  normalWorldGeometry,
  positionWorld,
  mix,
  texture,
  smoothstep,
  bumpMap,
  uv,
  vec3,
  float,
} from 'three/tsl'
import { noise, random, clamp, smooth } from './land'
let albedo: T.DataTexture | undefined
// Periodic irregular bedding planes, vein cracks, and dry weathering at several scales.
function layers() {
  if (albedo) return albedo
  const n = 512,
    pixels = new Uint8Array(n * n * 4),
    rand = random(87652)
  const cell = (u: number, v: number, k: number) => {
    const x = u * k,
      z = v * k
    return (
      ((1 - u) * noise(x, z) + u * noise(x - k, z)) * (1 - v) +
      ((1 - u) * noise(x, z - k) + u * noise(x - k, z - k)) * v
    )
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n,
        a = cell(u, v, 6),
        b = cell(u, v, 15),
        c = cell(u, v, 53),
        d = cell(u, v, 104)
      const ripple = a * 0.27 + b * 0.14 + c * 0.06 + d * 0.03
      const band = v * 9 + ripple + u + 2
      const seam = band % 1
      const split = Math.abs(Math.sin(Math.PI * (u * 8 + v * 2 + b * 0.56 + c * 0.12)))
      const occlusion = smooth(0.18, 0, seam) * 0.41 + smooth(0.16, 0.01, split) * 0.28
      const mineral = clamp(
        0.68 +
          0.15 * a +
          0.13 * b +
          0.16 * c +
          0.09 * d +
          rand() * 0.11 -
          occlusion +
          0.08 * Math.sin(band * 6.28),
      )
      pixels.set([mineral * 255, mineral * 246, mineral * 236, 255], (i + j * n) * 4)
    }
  const tex = new T.DataTexture(pixels, n, n)
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.needsUpdate = true
  albedo = tex
  return tex
}

export function limestone(sand?: T.Texture) {
  const m = new T.MeshStandardNodeMaterial({ roughness: 0.93, vertexColors: !!sand })
  const tex = layers()
  const n = normalWorldGeometry
  const scale = sand ? 0.032 : 0.108
  const yz = texture(tex, positionWorld.zy.mul(scale)).r
  const xy = texture(tex, positionWorld.xy.mul(scale)).r
  const xz = texture(tex, positionWorld.xz.mul(scale)).r
  const stone = mix(mix(xy, yz, n.x.abs()), xz, n.y.abs().pow(2))
    .mul(1.64)
    .sub(0.32)
    .max(0.06)
  const accent = texture(tex, positionWorld.xz.add(positionWorld.y.mul(0.5)).mul(scale * 3.41)).r
  const ridged = stone.mul(accent.mul(0.51).add(0.68))
  const rocky = smoothstep(0.03, 0.36, n.y.oneMinus()).mul(0.94)
  const color = sand ? mix(texture(sand, uv()).r, ridged, rocky) : ridged
  m.colorNode = vec3(color)
  m.normalNode = bumpMap(color, float(sand ? 0.19 : 0.11))
  return m
}
