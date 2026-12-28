import * as T from 'three/webgpu'
import {
  cameraPosition,
  mix,
  normalLocal,
  positionLocal,
  positionWorld,
  smoothstep,
  uniform,
  vec2,
  vec3,
} from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Building } from '../flight'
import { basin } from '../architecture/interior'

const mouths = [-2.56, 0, 2.56]
const waterY = 0.42

function jets() {
  const parts: T.BufferGeometry[] = []
  const pool = new T.PlaneGeometry(7.98, 1.91).rotateX(-Math.PI / 2).translate(0, 0, -5.68)
  parts.push(pool)
  for (const x of mouths) {
    const path = new T.QuadraticBezierCurve3(
      new T.Vector3(x, 0.714, -6.026),
      new T.Vector3(x, 0.714, -5.93),
      new T.Vector3(x, -0.018, -5.834),
    )
    const jet = new T.TubeGeometry(path, 26, 0.034, 10)
    const pos = jet.getAttribute('position')
    for (let i = 0; i < pos.count; i++) {
      const thinning = 1 - 0.42 * Math.sqrt(Math.max(0, 1 - pos.getY(i) / 0.714))
      const t = path.getPointAt(Math.floor(i / 11) / 26)
      pos.setXYZ(
        i,
        x + (pos.getX(i) - x) * thinning,
        t.y + (pos.getY(i) - t.y) * thinning,
        t.z + (pos.getZ(i) - t.z) * thinning,
      )
    }
    jet.computeVertexNormals()
    parts.push(jet)
  }
  return mergeGeometries(parts)
}

/** One shared draw for the nearest basin. Three jets leave the brass outlets
 * horizontally and thin as they accelerate. Ripples fade toward the stone. */
export class Spring {
  private clock = uniform(0)
  private light = uniform(1)
  readonly root: T.Mesh
  constructor() {
    const mat = new T.MeshBasicNodeMaterial()
    const p = positionLocal.xz
    const t = this.clock
    const dx = p.x.div(2.56).round().mul(2.56).sub(p.x)
    const offset = vec2(dx, p.y.add(5.834)),
      r = offset.length()
    const impact = smoothstep(0.015, 0.132, r).oneMinus()
    const jitter = p.x.mul(35).add(t.mul(3.25)).sin().mul(p.y.mul(23).add(t).cos())
    const phase = r.mul(47).sub(t.mul(10.6)).add(dx.mul(2.4).sin()).add(jitter.mul(0.43))
    const ring = phase.sin().mul(smoothstep(0.02, 1.36, r).oneMinus())
    const caustic = p.y
      .mul(13)
      .add(p.x.mul(7.9).sin())
      .sub(t.mul(1.33))
      .sin()
      .add(p.x.mul(9).add(p.y.mul(12).add(t).cos()).cos())
    const twinkle = p.x.mul(87).add(p.y.mul(69)).add(t.mul(8)).sin()
    const undulation = ring.mul(0.53).add(caustic.mul(0.15)).add(twinkle.mul(0.073)).add(jitter.mul(0.08))
    const basinNormal = vec3(undulation.mul(0.17), 1, ring.mul(0.14).add(twinkle.mul(0.019))).normalize()
    const eye = cameraPosition.sub(positionWorld).normalize()
    const fresnel = eye.dot(basinNormal).clamp().oneMinus().pow(2)
    const grout = smoothstep(0.69, 0.98, p.y.add(5.68).abs()).oneMinus()
    const aqua = mix(
      vec3(0.003, 0.037, 0.047),
      vec3(0.032, 0.314, 0.31),
      caustic.mul(0.14).add(0.45).add(undulation.mul(0.24)),
    )
    const highlight = undulation.mul(1.85).add(fresnel).clamp().pow(7).mul(0.272)
    const sheet = aqua
      .add(vec3(0.3, 0.207, 0.135).mul(fresnel))
      .add(vec3(0.72, 0.89, 0.92).mul(highlight))
      .mul(grout.mul(0.6).add(0.4))
      .add(impact.mul(0.8).mul(twinkle.mul(0.22).add(0.83)))
    const glint = normalLocal.dot(eye).abs().oneMinus().pow(2)
    const flow = positionLocal.y.mul(94).add(t.mul(37)).add(normalLocal.x.mul(3)).sin()
    const jet = mix(
      vec3(0.038, 0.13, 0.17),
      vec3(0.56, 0.89, 0.99),
      flow.mul(0.16).add(0.23).add(glint.mul(0.59)),
    ).add(glint.mul(1.3))
    mat.colorNode = mix(sheet, jet, smoothstep(0.001, 0.016, positionLocal.y)).mul(this.light)
    this.root = new T.Mesh(jets(), mat)
    this.root.name = 'Ovdan suyu'
  }
  update(time: number, eye: T.Vector3, cisterns: Building[], daylight: number) {
    let nearest: Building | undefined
    for (const b of cisterns) {
      if (
        !b.broken &&
        (time === 0 || (Math.abs(b.x - eye.x) < 28 && Math.abs(b.z - eye.z) < 28 && Math.abs(b.y - eye.y) < 20))
      ) {
        nearest = b
        break
      }
    }
    this.root.visible = !!nearest
    if (!nearest) return
    this.root.position.set(nearest.x, nearest.y + basin + waterY, nearest.z)
    this.light.value = 0.47 + daylight * 0.52
    this.clock.value = time % 2048
  }
}
