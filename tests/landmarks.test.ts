import test from 'node:test'
import assert from 'node:assert/strict'
import { InstancedMesh, LOD, Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { buildStructure, fireSockets, setGateOpen, type StructureKind } from '../src/architecture'
import { cityTop, maidenTop, templeCeiling, templeTop, towerCourtTop } from '../src/architecture/collision'
import { bastions, cellCounts, gates, halls, walls } from '../src/architecture/survey'
import { Collision, Flight, mapCamera } from '../src/flight'
import { Heightfield, sites } from '../src/land'

const tiers = (kind: StructureKind, site?: string) => {
  const model = buildStructure(kind, 'shirvan', site)
  model.updateMatrixWorld()
  const lod = model.getObjectByName('architecture-lod')
  assert.ok(lod instanceof LOD)
  return lod.levels.map(({ object }) => {
    const shell = object.getObjectByName(kind + '-shell')
    assert.ok(shell instanceof Mesh)
    return { object, shell }
  })
}
function hit(mesh: Mesh, x: number, y: number, z: number, axis: 'up' | 'down' | 'forward' = 'down') {
  const direction = axis === 'forward' ? new Vector3(0, 0, -1) : new Vector3(0, axis === 'up' ? 1 : -1, 0)
  const ray = new Raycaster(new Vector3(x, y, z), direction)
  return ray.intersectObject(mesh, false)[0]?.point
}
function close(actual: number, expected: number, margin = 0.01) {
  assert.ok(Math.abs(actual - expected) < margin, `${actual} expected ${expected} ±${margin}`)
}

test('Every landmark tier has finite, indexed geometry inside its graded footprint', () => {
  for (const [kind, w, near, far] of [
    ['maiden', 23, -19, 19],
    ['temple', 36, -36, 36],
    ['city', 96, -76, 78],
  ] as const) {
    let last = Infinity
    for (const { shell } of tiers(kind)) {
      const geo = shell.geometry
      geo.computeBoundingBox()
      const { min, max } = geo.boundingBox!
      assert.ok(min.x >= -w && max.x <= w && min.z >= near && max.z <= far, kind)
      assert.ok(min.y < 0 && max.y > 0)
      for (const name of ['position', 'normal', 'color', 'uv']) {
        assert.ok(geo.getAttribute(name).array.every(Number.isFinite), kind + ' ' + name)
      }
      const index = geo.getIndex()!
      assert.ok(index.count > 0 && index.count < last)
      last = index.count
    }
  }
})

test('The Maiden Tower and its tapered spur are 28 m high at every draw distance', () => {
  for (const { shell } of tiers('maiden')) {
    for (const [x, z] of [
      [0, 0],
      [6, -1],
      [10, 2],
      [19, 3],
    ]) {
      close(hit(shell, x, 48, z).y, 28)
      assert.equal(maidenTop(x, z), 28)
    }
    assert.equal(hit(shell, 15, 48, -6), undefined)
  }
  assert.equal(maidenTop(15, -6), -Infinity)
  assert.equal(maidenTop(-35, 0), -Infinity)
})

test('Both Baku portals open without disturbing another city or its banners', () => {
  const first = buildStructure('city', 'shirvan'),
    other = buildStructure('city', 'atabeg')
  const lod = first.getObjectByName('architecture-lod') as LOD
  const flags = lod.levels[0].object.getObjectByName('standard-shirvan')
  assert.ok(flags instanceof InstancedMesh && flags.count === bastions.length)
  for (const { object } of lod.levels) {
    const gate = object.getObjectByName('gate') as Mesh
    const shell = object.getObjectByName('city-shell') as Mesh
    for (const x of gates) {
      const stone = hit(shell, x, 11, 85, 'forward')
      assert.ok(!stone || stone.z < 0)
      close(hit(gate, x + 2, 11, 85, 'forward').z, 69, 0.71)
      close(hit(shell, x, 10, 67, 'up').y, 22)
      assert.equal(cityTop(x, 67, 10, false), 28)
      assert.equal(cityTop(x, 67, 10, true), 0.14)
      assert.equal(cityTop(x, 67, 21.08, true), 28)
      assert.ok(cityTop(x + 7.55, 67, 9, true) >= 28)
    }
  }
  setGateOpen(first, true)
  for (const { object } of lod.levels) assert.equal(object.getObjectByName('gate')!.visible, false)
  assert.equal(other.getObjectByName('gate')!.visible, true)
  setGateOpen(first, false)
  assert.equal(first.getObjectByName('gate')!.visible, true)
})

test('City walls, halls, landing decks and the two market lanes match their roof survey', () => {
  const { shell } = tiers('city')[0]
  for (const { x, z, height } of walls) {
    close(hit(shell, x, 60, z).y, height)
    close(cityTop(x, z), height)
  }
  for (const [x, z, , h] of bastions) {
    close(cityTop(x, z), h)
    close(hit(shell, x, 60, z).y, h)
  }
  for (const [x, z] of halls) close(hit(shell, x, 60, z).y, cityTop(x, z))
  for (const x of gates) for (let z = 0; z < 58; z++) assert.ok(cityTop(x, z) < 0.25)
  assert.equal(cityTop(-80, 56), -Infinity)
})

test('Atəşgah has 26 cells, a pierced altar, an open approach and five supported fire sockets', () => {
  assert.equal(
    cellCounts.reduce((n, k) => n + k, 0),
    26,
  )
  assert.equal(fireSockets('temple').length, 5)
  for (const { shell } of tiers('temple')) {
    for (const [x, y, z] of fireSockets('temple')) close(hit(shell, x, y + 0.71, z).y, y, 0.065)
    for (const [x, z] of [
      [0, 0],
      [0, 4],
      [-4, 0],
      [0, 24],
    ]) {
      const floor = hit(shell, x, 3, z).y
      close(floor, templeTop(x, z, 3), 0.065)
      close(hit(shell, x, 3, z, 'up').y, templeCeiling(x, z))
      close(hit(shell, x, 19, z).y, templeTop(x, z))
    }
  }
  assert.equal(templeCeiling(4, 4), Infinity)
  assert.equal(templeTop(4, 4, 3), 10.95)
  assert.equal(templeTop(20, 17), 0.18)
  assert.equal(templeTop(-33, 32), -Infinity)
})

test('A full-speed pass through either breached city gate and map exits under Atəşgah clear the stone', () => {
  const world = new Collision(new Heightfield())
  const city = world.list.find(b => b.kind === 'city')!
  const keys = new Set(['KeyW', 'ShiftLeft'])
  for (const x of gates) {
    city.broken = false
    const pilot = new Flight(world)
    pilot.pos.set(city.x + x, city.y + 11, city.z + 101)
    for (let i = 0; i < 72; i++) pilot.tick(1 / 60, keys, 0, 0)
    assert.ok(pilot.pos.z >= city.z + 77)
    city.broken = true
    for (let i = 0; i < 120 && pilot.pos.z > city.z + 15; i++) pilot.tick(1 / 60, keys, 0, 0)
    assert.ok(pilot.pos.z <= city.z + 15)
    close(pilot.pos.y, city.y + 11)
  }
  const [tx, tz, th] = sites.ateshgah
  const { shell } = tiers('temple')[0]
  for (const [x, z] of [
    [0, 24],
    [0, 0],
    [1, 4],
    [-4, 1],
  ]) {
    const start = new Vector3(tx + x, th + 4, tz + z)
    let last = start
    for (let i = 1; i <= 18; i++) {
      const end = mapCamera(start, i / 130, world)
      const dir = end.clone().sub(last)
      const origin = last.clone().sub(new Vector3(tx, th, tz))
      const ray = new Raycaster(origin, dir.clone().normalize(), 0, dir.length())
      assert.equal(ray.intersectObject(shell, false).length, 0)
      last = end
    }
  }
})

test('Local tower variants share landing heights, a well in the court and a gate in the outer wall', () => {
  for (const [kind, site, y] of [
    ['round', 'nardaran', 25],
    ['round', 'mardakanRound', 22],
    ['square', 'ramana', 22],
  ] as const) {
    const model = tiers(kind, site)
    if (kind === 'round') {
      const [x, h, z] = fireSockets(kind, site)[0]
      close(hit(model[0].shell, x, h + 1, z).y, h, 0.06)
    }
    assert.notEqual(model[0].shell.geometry, tiers(kind)[0].shell.geometry)
    for (const { shell } of model) {
      close(hit(shell, 0, 50, 0).y, y)
      close(hit(shell, 0, 50, 16).y, towerCourtTop(0, 16, kind === 'round'))
    }
    close(hit(model[0].shell, 12, 20, 7).y, towerCourtTop(12, 7, kind === 'round'), 0.09)
  }
})

test('House sightline through both doorways reaches the back room beneath load-bearing rafters', () => {
  const { shell } = tiers('house')[0]
  assert.ok(hit(shell, -0.48, 2.27, 8, 'forward').z < -4)
  close(hit(shell, 0, 2.27, -1, 'up').y, 5.19)
})

test('Fire sockets retain a solid brazier on both round towers at every distance', () => {
  for (const site of ['nardaran', 'mardakanRound']) {
    const [[x, y, z]] = fireSockets('round', site)
    for (const { shell } of tiers('round', site)) {
      const top = hit(shell, x, y + 1, z)
      assert.ok(top)
      close(top.y, y)
    }
  }
})
