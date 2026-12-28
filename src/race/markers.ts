import * as T from 'three/webgpu'
import { Mason, GOLD, IRON, WALNUT } from '../architecture/geometry'
import { wavingStandard } from '../architecture/standards'
import { gates, width, type CaspianRace } from './course'

function buoy() {
  const m = new Mason(0)
  m.lathe(
    0,
    0,
    0,
    [
      [2.3, -1.7],
      [3.2, 0.4],
      [3.08, 1.5],
      [2.27, 2.3],
      [1.96, 2.52],
    ],
    WALNUT,
    20,
  )
  for (const [h, r] of [
    [0.18, 3.24],
    [1.12, 3.17],
    [2.39, 2.23],
  ]) {
    m.drum(0, h, 0, r, 0.21, GOLD, 20, r - 0.04)
  }
  m.drum(0, 2.4, 0, 1.96, 0.69, 'girih', 20)
  m.drum(0, 2.9, 0, 1.64, 0.75, IRON, 16, 1.18)
  m.drum(0, 3.6, 0, 1.23, 0.34, GOLD, 16)
  m.drum(0, 3.91, 0, 0.42, 10.54, WALNUT, 14, 0.25)
  for (const y of [4.12, 6.51, 7.12, 13.86, 14.32]) m.drum(0, y, 0, 0.49, 0.24, GOLD, 12)
  m.around(0, 4, 0, 0.55, 8, () => m.block(0, 0, 0, 0.19, 1.75, 0.12, GOLD, 0.05))
  m.lathe(
    0,
    14.48,
    0,
    [
      [0.51, 0],
      [1.14, 0.54],
      [1.07, 0.71],
      [0.8, 0.88],
    ],
    GOLD,
    10,
  )
  m.around(0, 15.28, 0, 0.74, 6, () => m.block(0, 0, 0, 0.12, 1.94, 0.14, IRON))
  m.lathe(
    0,
    17.18,
    0,
    [
      [1.12, 0],
      [1.1, 0.21],
      [0.48, 0.55],
      [0.11, 1.7],
    ],
    GOLD,
    10,
  )
  m.around(0, 1.54, 0, 2.98, 20, () => {
    m.block(0, -0.31, 0, 0.24, 0.62, 0.18, IRON, 0.04)
    m.block(0, -0.19, 0.15, 0.11, 0.17, 0.17, GOLD)
  })
  return m.mesh('Şamandıra')
}

// Only the next few pairs of pennants are needed. Their geometry, brocade
// and metal atlas are shared with the fortresses. The lanterns mark the active pair.
export class RaceMarkers {
  readonly root = new T.Group()
  private readonly model = buoy()
  private readonly flag = wavingStandard('atabeg', [0, 3.95, 0, 8.32])
  private readonly buoys = new T.InstancedMesh(this.model.geometry, this.model.material, 8)
  private readonly flags = new T.InstancedMesh(this.flag.geometry, this.flag.material, 8)
  private readonly lamps = new T.InstancedMesh(
    new T.CylinderGeometry(0.66, 0.7, 1.87, 12),
    new T.MeshBasicMaterial({ color: 0xffffff }),
    8,
  )
  private readonly transform = new T.Object3D()
  private readonly shine = new T.Color()
  private readonly next = new T.Color(0.13, 0.65, 0.63)
  constructor() {
    this.root.name = 'Şah dilindən Bakı buxtasına'
    this.root.visible = false
    for (const part of [this.buoys, this.flags, this.lamps]) {
      part.instanceMatrix.setUsage(T.DynamicDrawUsage)
      part.frustumCulled = false
      this.root.add(part)
    }
    this.buoys.castShadow = this.buoys.receiveShadow = true
    for (let i = 0; i < 8; i++) this.lamps.setColorAt(i, this.next)
  }
  update(t: number, race: CaspianRace) {
    this.root.visible = race.active
    if (!race.active) return
    const obj = this.transform
    const start = Math.max(0, race.passed - 1),
      end = Math.min(gates.length, start + 4)
    let n = 0
    this.shine.setRGB(7 + Math.sin(4 * t), 3.73, 0.68)
    for (let i = start; i < end; i++) {
      const gate = gates[i]
      for (const side of [-1, 1]) {
        const x = gate.pos.x + side * gate.side.x * width
        const z = gate.pos.z + side * gate.side.z * width
        const phase = t * 1.58 + x * 0.083 - z * 0.02
        obj.position.set(x, 0.21 * Math.sin(phase), z)
        obj.rotation.set(0.034 * Math.sin(phase * 1.34), -0.15, 0.049 * Math.cos(phase))
        obj.scale.setScalar(1)
        obj.updateMatrix()
        this.buoys.setMatrixAt(n, obj.matrix)
        obj.translateY(16.23)
        obj.updateMatrix()
        this.lamps.setMatrixAt(n, obj.matrix)
        this.lamps.setColorAt(n, i === race.passed ? this.shine : this.next)
        obj.translateY(this.flag.position.y - 16.23)
        obj.translateX(this.flag.position.x)
        obj.rotateY(-0.79)
        obj.scale.copy(this.flag.scale)
        obj.updateMatrix()
        this.flags.setMatrixAt(n, obj.matrix)
        n++
      }
    }
    for (const part of [this.buoys, this.flags, this.lamps]) {
      part.count = n
      part.instanceMatrix.needsUpdate = true
    }
    this.lamps.instanceColor!.needsUpdate = true
  }
}
