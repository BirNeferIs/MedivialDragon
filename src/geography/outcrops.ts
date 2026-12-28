import { Box3, Matrix4, Ray, Vector3, type InstancedMesh } from 'three/webgpu'
import type { Heightfield } from '../land'

type Rock = { box: Box3; world: Matrix4; inverse: Matrix4 }
const bucket = (x: number, z: number) => x * 512 + z
const cell = (x: number) => Math.floor(x / 24)

/** Reuse the original local triangles across thousands of transformed stones.
 * Only the stones in the query cell can be intersected. The common empty
 * case performs a single lookup, with no objects allocated during flight. */
export class Outcrops {
  private readonly index = new Map<number, Rock[]>()
  private readonly vertices: Vector3[] = []
  private readonly ray = new Ray()
  private readonly hit = new Vector3()
  count = 0
  constructor(instances: InstancedMesh, _land: Heightfield) {
    const geo = instances.geometry
    if (!geo.boundingBox) geo.computeBoundingBox()
    const pos = geo.getAttribute('position'),
      ids = geo.getIndex()
    for (let i = 0; i < (ids ? ids.count : pos.count); i++)
      this.vertices.push(new Vector3().fromBufferAttribute(pos, ids ? ids.getX(i) : i))
    const world = new Matrix4(),
      bounds = new Box3()
    for (let i = 0; i < instances.count; i++) {
      instances.getMatrixAt(i, world)
      bounds.copy(geo.boundingBox!).applyMatrix4(world)
      // A small or partly buried stone may still overhang a steep slope.
      // Cull by the real transformed bounds at the query, never the centre.
      const stone = { box: bounds.clone(), world: world.clone(), inverse: world.clone().invert() }
      for (let j = cell(bounds.min.z); j <= cell(bounds.max.z); j++) {
        for (let k = cell(bounds.min.x); k <= cell(bounds.max.x); k++) {
          const key = bucket(k, j)
          const group = this.index.get(key)
          if (group) group.push(stone)
          else this.index.set(key, [stone])
        }
      }
      this.count++
    }
  }
  at(x: number, z: number) {
    const rocks = this.index.get(bucket(cell(x), cell(z)))
    if (!rocks) return -Infinity
    const { vertices, ray, hit } = this
    let top = -Infinity
    for (const { box, world, inverse } of rocks) {
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z || box.max.y <= top) continue
      ray.origin.set(x, box.max.y + 1, z).applyMatrix4(inverse)
      ray.direction.set(0, -1, 0).transformDirection(inverse)
      for (let i = 0; i < vertices.length; i += 3) {
        if (ray.intersectTriangle(vertices[i], vertices[i + 1], vertices[i + 2], true, hit))
          top = Math.max(top, hit.applyMatrix4(world).y)
      }
    }
    return top
  }
}
