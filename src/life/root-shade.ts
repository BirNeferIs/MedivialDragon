import * as T from 'three/webgpu'
import { HALF, STEP, smooth, type Heightfield } from '../land'

export type Plant = {
  shrub: boolean
  matrix: T.Matrix4
  colour: T.Color
  rank: number
  tiles?: [number, number]
}

function contact() {
  const n = 64,
    pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const r = Math.hypot(((i % n) + 0.5) / n - 0.5, (Math.floor(i / n) + 0.5) / n - 0.5)
    const alpha = 0.38 * smooth(0.49, 0.029, r) + 0.23 * smooth(0.21, 0, r)
    pixels.set([255, 255, 255, Math.round(alpha * 255)], i * 4)
  }
  const map = new T.DataTexture(pixels, n, n)
  map.generateMipmaps = map.needsUpdate = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  return new T.MeshBasicMaterial({
    color: 0x2a1f19,
    map,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
}

const shadow = contact()

// Project each footprint onto the actual terrain grid. Reuse its diagonal,
// including when the trunk is just over a cell edge on a steep slope.
export function shadeTiles(land: Heightfield, patches: { plants: Plant[] }[]) {
  const points: number[] = [],
    uv: number[] = []
  const cell = (x: number) => Math.floor((x + HALF) / STEP) * STEP - HALF
  for (const patch of patches)
    for (const p of patch.plants) {
      if (!p.shrub) continue
      const m = p.matrix.elements,
        x = m[12],
        z = m[14]
      const r = 1.69 * Math.hypot(m[0], m[2])
      const start = points.length / 3
      for (let a = cell(x - r); a < x + r; a += STEP)
        for (let b = cell(z - r); b < z + r; b += STEP)
          for (let i = 0; i < 4; i++) {
            const u = a + (i % 2) * STEP,
              v = b + (i >> 1) * STEP
            points.push(u, land.ground(u, v), v)
            uv.push(0.5 + (u - x) / (2 * r), 0.5 + (v - z) / (2 * r))
          }
      p.tiles = [start, points.length / 3]
    }
  return { position: new T.Float32BufferAttribute(points, 3), uv: new T.Float32BufferAttribute(uv, 2) }
}

/** Static vertex buffers, one small index upload for the active shrubs. */
export class RootShade {
  readonly mesh: T.Mesh
  private readonly index: T.BufferAttribute
  count = 0
  constructor(tiles: ReturnType<typeof shadeTiles>) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', tiles.position)
    g.setAttribute('uv', tiles.uv)
    this.index = new T.BufferAttribute(new Uint32Array(tiles.position.count * 1.5), 1)
    g.setIndex(this.index)
    this.mesh = new T.Mesh(g, shadow)
    this.mesh.name = 'Yulğun kölgəsi'
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  add([start, end]: [number, number]) {
    const ids = this.index.array
    for (let i = start; i < end; i += 4) {
      ids[this.count++] = i
      ids[this.count++] = i + 2
      ids[this.count++] = i + 1
      ids[this.count++] = i + 1
      ids[this.count++] = i + 2
      ids[this.count++] = i + 3
    }
  }
  upload() {
    this.mesh.visible = this.count > 0
    this.mesh.geometry.setDrawRange(0, this.count)
    if (!this.count) return
    this.index.clearUpdateRanges()
    this.index.addUpdateRange(0, this.count)
    this.index.needsUpdate = true
  }
}
