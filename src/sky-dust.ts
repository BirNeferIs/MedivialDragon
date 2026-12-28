import * as T from 'three/webgpu'
import { random, smooth, type Heightfield } from './land'

const count = 260
const steps = 12

// Draw all sand streamers together. Sample the same terrain triangles as
// the dragon's feet so the transparent edges bend over the dunes.
export class SandDrift {
  private readonly gusts: T.Vector3[] = []
  private readonly positions = new T.BufferAttribute(new Float32Array(count * (steps + 1) * 6), 3)
  readonly mesh: T.Mesh<T.BufferGeometry, T.MeshBasicMaterial>

  constructor(
    private readonly land: Heightfield,
    map: T.Texture,
  ) {
    const geometry = new T.BufferGeometry()
    const uv: number[] = [],
      indices: number[] = []
    const wind = random(5602)
    for (let i = 0; i < count; i++) {
      this.gusts.push(new T.Vector3(580 * wind(), wind(), 580 * wind()))
      for (let j = 0; j <= steps; j++) {
        const p = uv.length / 2
        if (j < steps) indices.push(p, p + 2, p + 1, p + 1, p + 2, p + 3)
        uv.push(j / steps, 0, j / steps, 1)
      }
    }
    geometry.setIndex(indices)
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geometry.setAttribute('position', this.positions.setUsage(T.DynamicDrawUsage))
    this.mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        map,
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        forceSinglePass: true,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.name = 'Xəzri · qum'
  }

  update(
    t: number,
    pos: T.Vector3,
    eye: T.Vector3,
    storm: number,
    tint: T.Color,
    light: number,
    quality: number,
  ) {
    const { mesh, land, positions } = this
    // Let the loading pass compile this material before the first storm.
    mesh.visible = t === 0 || (storm > 0.01 && pos.y - land.floor(pos.x, pos.z) < 390)
    if (!mesh.visible) return
    mesh.material.opacity = 0.19 * storm
    mesh.material.color.setHex(0x435375).lerp(tint, light)
    let p = 0
    for (let i = 0; i < (quality > 0 ? count : 136); i++) {
      const s = this.gusts[i]
      const x = ((s.x - pos.x + 3190) % 580) + pos.x - 290
      const z = ((s.z + t * (24 + 12 * s.y) - pos.z + 3190) % 580) + pos.z - 290
      const y = land.ground(x, z)
      if (y < 2 || y > 160) continue
      // Keep a projected width when looking into the wind. At grazing
      // angles a strip parallel to the wind would collapse into a bright line.
      const yaw = Math.atan2(eye.x - x, eye.z - z) + 0.24 * Math.sin(s.x)
      const width = 31 + 46 * s.y
      const dx = Math.cos(yaw) * width,
        dz = -Math.sin(yaw) * width
      const depth = 6 + 12 * s.y + 1.5 * Math.sin(s.x + t)
      for (let j = 0; j <= steps; j++) {
        const a = j / steps - 0.5
        const u = x + a * dx,
          v = z + a * dz
        const floor = land.floor(u, v)
        const lift = depth * smooth(0, 4, floor) * smooth(17, 5, Math.abs(floor - y))
        positions.setXYZ(p++, u, floor + 0.42, v)
        positions.setXYZ(p++, u, floor + 0.42 + lift, v)
      }
    }
    mesh.geometry.setDrawRange(0, (p / (2 * (steps + 1))) * steps * 6)
    positions.needsUpdate = true
  }
}
