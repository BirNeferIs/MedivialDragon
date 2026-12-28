import { Outcrops } from './geography/outcrops'
import { Mason } from './architecture/geometry'
import { ruin } from './combustion/rubble'
import { limestone } from './stone'
import { Courtyards } from './geography/courtyards'
import { Plantings } from './geography/cypress'
import * as T from 'three/webgpu'
import {
  buildStructure,
  setBattlementsBroken,
  setGateOpen,
  animateStructures,
  fireSockets,
} from './architecture'
import { type Building, canCollapse, Collision, perchY, villageFootprints } from './flight'
import { VillageMesh } from './life/navigation'
import { Life } from './life'
import { CoastLife } from './life/coast'
import { blocksOilWorks, OilFields, wells } from './geography/oil'
import { fields, fleet, random, roads, sites, villages } from './land'
import type { FireSource } from './effects-api'

export class Realm {
  readonly root = new T.Group()
  readonly life: Life
  private readonly coast: CoastLife
  private readonly oil: OilFields
  private readonly yards = new Courtyards()
  private readonly plantings: Plantings
  readonly structures = new Map<Building, T.Group>()
  readonly torches: FireSource[] = []
  readonly eternal: FireSource[] = []
  readonly lair = new T.Vector3(sites.lair[0], sites.lair[2], sites.lair[1])
  private readonly crystals: T.Mesh[] = []
  private readonly ruins = new Map<boolean, T.Mesh>()
  private readonly sockets = new Map<Building, FireSource[]>()
  constructor(public collision: Collision) {
    const { land } = collision
    this.plantings = new Plantings(land)
    this.root.add(this.plantings.root)
    this.coast = new CoastLife(collision)
    this.root.add(this.coast.root)
    this.life = new Life(land.floor, (x, z) => collision.at(x, z))
    const footprints = villageFootprints(collision.list)
    this.life.villages = villages.map(([x, z, h]) => new VillageMesh(x, z, h, footprints))
    this.root.add(this.life.root, this.yards.root)
    let household = 0
    for (const b of collision.list) {
      const banner =
        b.site === 'palace' ? 'safavid' : b.kind === 'caravanserai' || b.kind === 'round' ? 'atabeg' : 'shirvan'
      const group = buildStructure(b.kind, banner, b.site, b.kind === 'house' ? household++ : 0)
      group.position.set(b.x, b.y, b.z)
      this.root.add(group)
      this.structures.set(b, group)
      const lights = fireSockets(b.kind, b.site).map(([u, v, w, height]) => ({
        pos: new T.Vector3(b.x + u, b.y + v, b.z + w),
        height,
      }))
      this.sockets.set(b, lights)
      this.torches.push(...lights)
      if (b.kind === 'square' || b.kind === 'round') {
        this.life.add('ballista', b.x + 5, b.z + 4, perchY(b))
      }
      if (b.kind === 'city') {
        for (const dx of [-13, 34]) this.life.add('ballista', b.x + dx, b.z + 67, b.y + 33)
      }
      if (b.kind === 'palace') {
        for (const side of [-1, 1]) {
          this.life.add('ballista', b.x + side * 82, b.z + 60, b.y + 46)
          this.life.add('ballista', b.x + side * 82, b.z - 60, b.y + 53, Math.PI)
        }
      }
    }
    this.oil = new OilFields(land, this.eternal)
    this.root.add(this.oil.root)
    for (const [x, z] of [sites.balaxani, sites.suraxani]) {
      for (const [u, v] of wells) this.life.add('well', x + u, z + v)
      const north = x === sites.balaxani[0]
      this.life.add('cart', x + (north ? 80 : -14), z + (north ? -59 : 62))
      this.life.add('sign', x + 61, z + 29)
    }
    for (const [x, z] of villages) {
      for (let i = 0; i < 4; i++) this.life.add('villager', x - 38 + i * 18, z + 17)
      this.life.add('sign', x + 36, z + 5)
      this.life.add('torch', x - 15, z + 12)
      this.life.add('torch', x + 15, z + 12)
    }
    for (const [x, z] of roads) {
      for (let i = 0; i < 6; i++) this.life.add(i === 0 ? 'cart' : 'camel', x + (i - 3) * 9, z)
    }
    for (const [i, [x, z]] of fields.entries()) {
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) this.life.add(i % 2 ? 'wheat' : 'saffron', x + 27 * a, z + 27 * b)
    }
    for (const [x, z] of fleet) this.life.add('ship', x, z)
    for (let i = 0; i < 13; i++) {
      const x = sites.yanardag[0] + (i - 6) * 8,
        z = sites.yanardag[1] + Math.sin(i) * 7
      this.eternal.push({ pos: new T.Vector3(x, land.floor(x, z), z), height: 9 + Math.sin(i * 7) * 4 })
    }
    const obstacles = this.life.actors.filter(a => ['well', 'ballista', 'torch', 'sign'].includes(a.kind))
    collision.blocksFoot = (x, z, y) => {
      if (blocksOilWorks(x, z, y)) return true
      for (const a of obstacles) {
        if (a.dead) continue
        const p = a.root.position
        if (y < p.y - 1.75 || y > p.y + a.height) continue
        const radius = a.kind === 'well' ? 1.96 : a.kind === 'ballista' ? 1.78 : 0.54
        if ((p.x - x) ** 2 + (p.z - z) ** 2 < radius * radius) return true
      }
      return false
    }
    this.buildLair()
  }
  private buildLair() {
    const grotto = new T.Group(),
      r = random(866)
    const outer = limestone()
    const rock = new T.DodecahedronGeometry(1, 4)
    const p = rock.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i)
      const scale =
        0.92 + 0.074 * Math.sin(x * 5 + z * 8) * Math.sin(y * 13 - z * 3) + 0.042 * Math.cos(y * 18 + x * 7)
      p.setXYZ(i, x * scale, Math.floor(y * scale * 19 + x * 0.32) / 19, z * scale)
    }
    rock.computeVertexNormals()
    const stones = new T.InstancedMesh(rock, outer, 46)
    const o = new T.Object3D()
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI
      o.scale.set(6 + r() * 4, 5 + r() * 5, 10 + r() * 7)
      o.position.set(Math.cos(a) * 24, Math.sin(a) * 22, (r() - 0.5) * 9)
      o.rotation.set(0.3 * r(), r() * 4, a)
      o.updateMatrix()
      stones.setMatrixAt(i, o.matrix)
      stones.setColorAt(i, new T.Color(0x927664).multiplyScalar(0.65 + r() * 0.6))
    }
    stones.castShadow = true
    stones.receiveShadow = true
    grotto.add(stones)
    this.collision.caveRocks = new Outcrops(stones, this.collision.land)
    const dais = new Mason(0)
    dais.lathe(
      0,
      -0.2,
      0,
      [
        [10, 0],
        [10, 0.52],
        [9, 0.52],
        [9, 0.92],
        [8, 0.92],
        [8, 1.4],
      ],
      'ashlar',
      24,
    )
    dais.lathe(
      0,
      1.2,
      0,
      [
        [7.8, 0],
        [7.8, 0.7],
      ],
      'girih',
      24,
    )
    dais.lathe(
      0,
      1.91,
      0,
      [
        [8, 0],
        [8, 0.23],
        [7.8, 0.36],
      ],
      'slate',
      24,
    )
    dais.lathe(
      0,
      2.28,
      0,
      [
        [3.3, 0],
        [2.8, 0.49],
        [2.4, 1.08],
        [3, 1.33],
      ],
      'mosaic',
      20,
    )
    dais.around(0, 2.31, 0, 6.4, 16, () => {
      dais.block(0, 0, 0, 0.21, 0.23, 1.62, 0xc59a59)
      dais.block(0, 0.04, -0.48, 0.81, 0.26, 0.22, 0xb37637)
    })
    const shrine = dais.mesh('Ancient altar')
    grotto.add(shrine)
    const stone = new T.LatheGeometry(
      [
        new T.Vector2(0, -1),
        new T.Vector2(0.65, -0.58),
        new T.Vector2(0.83, 0.42),
        new T.Vector2(0.54, 0.74),
        new T.Vector2(0, 1),
      ],
      6,
    )
    for (let j = 0; j < 7; j++) {
      const crystal = new T.Mesh(
        stone,
        new T.MeshStandardMaterial({
          color: 0xffb554,
          metalness: 0.55,
          roughness: 0.15,
          emissive: j % 2 ? 0x056abb : 0xff6d08,
          emissiveIntensity: 2,
        }),
      )
      crystal.position.set(Math.sin(j) * 5.8, 5, Math.cos(j) * 5.8)
      crystal.scale.set(1, j === 3 ? 4 : 2, 1)
      grotto.add(crystal)
      this.crystals.push(crystal)
    }
    this.torches.push({ pos: this.lair.clone().add(new T.Vector3(0, 2, 0)), height: 6 })
    grotto.position.copy(this.lair)
    this.root.add(grotto)
  }
  ruinTemplate(large: boolean) {
    let mesh = this.ruins.get(large)
    if (!mesh) {
      mesh = ruin(large)
      this.ruins.set(large, mesh)
    }
    return mesh
  }
  breakStructure(b: Building, broken = true) {
    if (b.broken === broken || b.kind === 'bridge' || b.kind === 'temple' || b.kind === 'maiden') return
    b.broken = broken
    const g = this.structures.get(b)!
    if (b.kind === 'palace' || b.kind === 'city') setGateOpen(g, broken)
    else if (!canCollapse(b)) setBattlementsBroken(g, broken)
    else {
      const large = b.kind === 'caravanserai'
      let pile = g.getObjectByName('ruin')
      if (!pile) {
        pile = this.ruinTemplate(large).clone()
        pile.rotation.y = b.x % 2 === 0 ? Math.PI : 0
        g.add(pile)
      }
      g.getObjectByName('architecture-lod')!.visible = !broken
      pile.visible = broken
      const district = this.life.villages.findIndex(mesh => mesh.inside(g.position))
      if (district !== -1) {
        const [x, z, h] = villages[district]
        this.life.villages[district] = new VillageMesh(x, z, h, villageFootprints(this.collision.list))
      }
      for (const light of this.sockets.get(b) ?? []) {
        const i = this.torches.indexOf(light)
        if (broken && i >= 0) this.torches.splice(i, 1)
        if (!broken && i < 0) this.torches.push(light)
      }
    }
  }
  update(t: number, eye: T.Vector3, quality: number) {
    this.coast.update(t, eye, quality)
    this.oil.update(eye, quality)
    this.yards.update(eye, quality)
    this.plantings.update(eye, quality)
    animateStructures(t)
    this.crystals.forEach((m, i) => {
      m.rotation.y = t * 0.8 + i
      m.position.y = 5 + Math.cos(t + i)
    })
    const birdsEye = eye.y > 1250
    for (const [b, g] of this.structures) {
      const hero = !canCollapse(b)
      g.visible = hero || birdsEye || g.position.distanceToSquared(eye) < (800 + 190 * quality) ** 2
    }
  }
}
