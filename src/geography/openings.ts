import * as T from 'three/webgpu'
import { positionWorld, uniform } from 'three/tsl'
import { stair } from '../architecture/interior'
import type { Building } from '../flight'

/** Cut only the tiles touching the six stairwells. The surrounding level
 * ground seals immediately on collapse, even if the shaft straddles a tile. */
export class Openings {
  private tiles: { tile: T.Mesh; normal: T.Material; cut: T.Material; building: Building }[] = []

  bind(tiles: T.Mesh[], buildings: Building[]) {
    for (const b of buildings) {
      if (b.kind !== 'ovdan') continue
      const center = uniform(new T.Vector2(b.x, b.z))
      const p = positionWorld.xz.sub(center)
      const shaft = p.x
        .abs()
        .lessThan(2.29)
        .and(p.y.greaterThan(-2.6))
        .and(p.y.lessThan(stair.entry - 0.02))
      const room = p.x.abs().lessThan(5.02).and(p.y.greaterThan(-6.96)).and(p.y.lessThan(-1.38))
      for (const tile of tiles) {
        const g = tile.geometry
        if (!g.boundingBox) g.computeBoundingBox()
        const bb = g.boundingBox!
        if (bb.min.x > b.x + 5.1 || bb.max.x < b.x - 5.1 || bb.min.z > b.z + 7 || bb.max.z < b.z - 7) continue
        const normal = tile.material as T.MeshStandardNodeMaterial
        const cut = normal.clone()
        cut.maskNode = shaft.or(room).not()
        this.tiles.push({ tile, normal, cut, building: b })
      }
    }
    this.update()
  }
  update() {
    for (const { tile, normal, cut, building } of this.tiles) tile.material = building.broken ? normal : cut
  }
}
