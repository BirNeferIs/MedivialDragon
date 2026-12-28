import * as T from 'three/webgpu'
import { random, type Heightfield } from '../land'
import { Model, surface } from '../life/model'
import { gardens } from './gardens'
import { quarters } from './plots'
import { bunchgrass } from '../life/steppe'

// Tapered sprays grow upwards and outwards from a woody axis. Keep a
// ragged silhouette, with a denser dark crown behind the fold of each spray.
function cypress() {
  const m = new Model(),
    rng = random(20467)
  m.tube(
    [
      [0, -0.4, 0],
      [0, 1.27, 0.035],
      [0, 3.97, -0.06],
      [0, 9.42, 0],
    ],
    [0.347, 0.22, 0.152, 0.03],
    0x5d442e,
    8,
  )
  const palette = [0x4b6737, 0x566a43, 0x374b2b, 0x5c7043, 0x49613e, 0x485825]
  const radius = (v: number) => 0.12 + Math.pow(Math.sin(Math.PI * v), 0.46) * (1.32 - 0.87 * v)
  for (let i = 0; i < 128; i++) {
    const v = i / 128,
      theta = i * 2.4
    const u = Math.cos(theta),
      w = Math.sin(theta)
    const y = 0.71 + v * 7.36
    const reach = radius(v) * (0.84 + 0.37 * rng())
    const s = (0.29 + 0.35 * rng()) * reach
    const colour = palette[Math.floor(rng() * palette.length)]
    const low = m.vertex([0, y, 0], colour, 0.36)
    const left = m.vertex([u * reach * 0.72 - s * w, y + 0.41, w * reach * 0.72 + s * u], colour, 0.71)
    const mid = m.vertex([u * reach, y + 0.62, w * reach], colour, 0.88)
    const right = m.vertex([u * reach * 0.72 + s * w, y + 0.38, w * reach * 0.72 - s * u], colour, 0.75)
    const tip = m.vertex([u * reach * 0.89, y + 1.25 + rng() * 0.48, w * reach * 0.89], colour, 1.22)
    m.tri(low, mid, left)
    m.tri(low, right, mid)
    m.tri(left, mid, tip)
    m.tri(mid, right, tip)
  }
  return m.geometry()
}

const cypressShape = cypress()
const grassShape = bunchgrass(false)
export class Plantings {
  readonly root = new T.Group()
  private trees: T.InstancedMesh
  private edges: T.InstancedMesh
  constructor(land: Heightfield) {
    const list = gardens(land).flatMap(g => g.trees)
    const trees = (this.trees = new T.InstancedMesh(cypressShape, surface, list.length))
    const edge = (this.edges = new T.InstancedMesh(
      grassShape,
      surface,
      list.length * 10 + quarters.length * 220,
    ))
    edge.count = 0
    const o = new T.Object3D(),
      c = new T.Color(),
      rng = random(738127)
    const border = (x: number, z: number, inner: number, outer: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const a = rng() * 6.28
        const r = inner + (outer - inner) * Math.sqrt(rng())
        const px = x + Math.sin(a) * r,
          pz = z + Math.cos(a) * r,
          h = land.ground(px, pz)
        const s = 0.42 + rng() * 0.76
        o.position.set(px, h, pz)
        o.scale.set(s, s * (0.66 + rng() * 0.32), s)
        o.rotation.y = a
        o.updateMatrix()
        edge.setMatrixAt(edge.count, o.matrix)
        edge.setColorAt(edge.count++, c.setHex(i % 3 ? 0xa3c275 : 0xffdf8a).multiplyScalar(0.71 + rng() * 0.48))
      }
    }
    for (const [i, t] of list.entries()) {
      o.position.set(t.x, t.y, t.z)
      o.rotation.y = t.angle
      o.scale.setScalar(t.scale)
      o.updateMatrix()
      trees.setMatrixAt(i, o.matrix)
      trees.setColorAt(i, c.setHex(i % 3 ? 0xdee4ff : 0xf9fbd2).multiplyScalar(0.77 + 0.46 * rng()))
      border(t.x, t.z, 0.59, 2.88, 10)
    }
    for (const q of quarters) {
      for (const p of q.lots) if (p.type === 'tree') border(p.x, p.z, p.scale + 0.13, p.scale + 1.54, 6)
      for (const [x, z] of [
        [-61, 14],
        [-47, 59],
        [-13, 49],
        [14, -54],
        [61, -5],
        [23, 23],
      ]) {
        border(q.x + x, q.z + z, 0.22, 3.8, 10)
      }
    }
    trees.name = 'Saray yolu · sərvlər'
    edge.name = 'Bağların kənarındakı otlar'
    edge.receiveShadow = trees.receiveShadow = trees.castShadow = true
    this.root.add(trees, edge)
  }
  update(eye: T.Vector3, q: number) {
    this.root.visible = eye.y < 1190
    this.trees.castShadow = q > 0
    this.edges.visible = q > 0 && eye.y < 340
  }
}
