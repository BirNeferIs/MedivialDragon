import assert from 'node:assert/strict'
import test from 'node:test'
import { BufferGeometry, Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { bridge, palace } from '../src/architecture/fortress'
import { Mason } from '../src/architecture/geometry'
import { Collision, Flight, mapCamera, perchY, windSpeed } from '../src/flight'
import { arches, Heightfield, sites, type Site } from '../src/land'

const land = new Heightfield()
const collision = new Collision(land)
const noKeys = new Set<string>(),
  boost = new Set(['ShiftLeft', 'KeyW'])

test('Spawn, fast travel and reset never embed the player in land or architecture', () => {
  const f = new Flight(collision)
  const spawn = f.pos.clone()
  assert.equal(spawn.y - land.floor(spawn.x, spawn.z), 35)
  for (const site of Object.keys(sites) as Site[]) {
    f.jumpTo(site)
    const { x, y, z } = f.pos
    assert.ok(y >= collision.at(x, z, y) + 2.5, site)
    assert.equal(f.speed, 0)
    assert.equal(f.landing, null)
    assert.equal(f.grounded, false)
  }
  f.hp = 0
  f.reset()
  assert.deepEqual(f.pos, spawn)
  assert.equal(f.hp, 100)
})

test('Khazri produces the defined speed envelope and gives a stamina-free tailwind', () => {
  for (const ice of [false, true]) {
    const nominal = ice ? 315 : 340
    for (const [yaw, expected] of [
      [0, nominal - 70],
      [Math.PI / 2, nominal],
      [Math.PI, nominal + 70],
    ]) {
      assert.ok(Math.abs(windSpeed(ice, yaw) * 3.6 - expected) < 1e-8)
      const f = new Flight(collision)
      f.pos.set(50, 700, -150)
      f.ice = ice
      f.yaw = yaw
      for (let frame = 0; frame < 300; frame++) f.tick(1 / 60, boost, 0, 0)
      assert.ok(Math.abs(f.speed * 3.6 - expected) < 0.1)
      if (yaw === Math.PI) assert.equal(f.energy, 100)
      else assert.ok(f.energy < 100)
    }
  }
})

test('A strong Khazri boosts either mount past 400 km/h and banks into crosswinds', () => {
  for (const ice of [false, true]) {
    const f = new Flight(collision)
    f.ice = ice
    f.yaw = Math.PI
    f.pos.set(150, 780, -900)
    for (let i = 0; i < 300; i++) f.tick(1 / 60, boost, 0, 0, 1)
    assert.ok(f.speed * 3.6 > 400 && f.speed * 3.6 < 440)
    assert.equal(f.energy, 100)
    f.yaw = Math.PI / 2
    for (let i = 0; i < 90; i++) f.tick(1 / 60, boost, 0, 0, 1)
    assert.ok(f.bank > 0.03 && f.bank < 0.08)
    assert.ok(windSpeed(ice, 0, 1) < windSpeed(ice, 0))
  }
})
test('Both dragons cross all five arches at over 300 km/h without wing, floor or ceiling contact', () => {
  const [, z] = sites.bridge
  for (const frequency of [30, 60, 144])
    for (const ice of [false, true])
      for (const x of arches) {
        const f = new Flight(collision)
        f.pos.set(x, 20, z - 93)
        f.yaw = Math.PI
        f.ice = ice
        let inside = 0
        for (let frame = 0; frame < 3 * frequency && f.pos.z < z + 45; frame++) {
          f.tick(1 / frequency, boost, 0, 0)
          if (Math.abs(f.pos.z - z) > 18) continue
          inside++
          assert.ok(f.speed * 3.6 > 300)
          assert.equal(f.pos.y, 20)
          for (const dx of [-15, 0, 15]) {
            assert.ok(collision.at(f.pos.x + dx, f.pos.z, f.pos.y + 10) < f.pos.y - 10)
          }
        }
        assert.ok(inside > 0 && f.pos.z >= z + 45)
      }
})

test('The bridge fast-travel approach lines up a straight, full-speed crossing', () => {
  const f = new Flight(collision)
  f.jumpTo('bridge')
  const [x, z] = sites.bridge
  let crossed = false
  for (let i = 0; i < 150; i++) {
    f.tick(1 / 60, boost, 0, 0)
    if (Math.abs(f.pos.z - z) > 6) continue
    assert.ok(Math.abs(f.pos.x - x) < 0.01)
    assert.ok(f.pos.y > 10 && f.pos.y < 30)
    assert.ok(f.speed * 3.6 > 300)
    crossed = true
  }
  assert.ok(crossed)
})

test('A climb inside the bridge cannot tunnel up through its arch', () => {
  const f = new Flight(collision)
  const [x, z] = sites.bridge
  f.pos.set(x, 20, z)
  const climb = new Set(['Space'])
  for (let i = 0; i < 120; i++) {
    const previous = f.pos.clone()
    f.tick(1 / 60, climb, 0, 0)
    assert.ok(f.pos.distanceTo(previous) < 1, 'abrupt vertical correction at bridge')
    assert.ok(f.pos.y < 43, 'climbed through the bridge deck')
  }
})

test('Each tower can be perched on from multiple directions and flown away from', () => {
  for (const b of collision.perches)
    for (const [dx, dz] of [
      [-64, 0],
      [64, 0],
      [0, 64],
      [0, -64],
    ]) {
      const f = new Flight(collision)
      f.pos.set(b.x + dx, b.y + 52, b.z + dz)
      f.land()
      for (let frame = 0; frame < 240 && !f.grounded; frame++) {
        const previous = f.pos.clone()
        f.tick(1 / 60, noKeys, 0, 0)
        assert.ok(f.pos.distanceTo(previous) <= 1)
        assert.ok(f.pos.y >= collision.at(f.pos.x, f.pos.z, f.pos.y) + 2.5)
      }
      assert.equal(f.grounded, true)
      assert.equal(f.perched, b)
      assert.deepEqual(f.pos, new Vector3(b.x, perchY(b) + 2.5, b.z))
      f.land()
      f.tick(1 / 60, noKeys, 0, 0)
      assert.equal(f.perched, null)
      assert.ok(!f.grounded && f.pos.y > perchY(b) + 2.5)
    }
})

test('Docking from below a tower roof clears the masonry without snapping upward', () => {
  for (const b of collision.perches)
    for (const [dx, dz] of [
      [-64, 0],
      [64, 0],
      [0, 64],
      [0, -64],
    ]) {
      const f = new Flight(collision)
      const x = b.x + dx,
        z = b.z + dz
      f.pos.set(x, collision.at(x, z) + 3, z)
      assert.ok(f.pos.y < perchY(b))
      f.land()
      for (let frame = 0; frame < 400 && !f.grounded; frame++) {
        const previous = f.pos.clone()
        f.tick(1 / 60, noKeys, 0, 0)
        assert.ok(f.pos.distanceTo(previous) <= 1, b.site + ' low approach')
        assert.ok(f.pos.y >= collision.at(f.pos.x, f.pos.z, f.pos.y) + 2.5)
      }
      assert.ok(f.grounded && f.perched === b)
      assert.deepEqual(f.pos, new Vector3(b.x, perchY(b) + 2.5, b.z))
    }
})

test('A grounded rider can walk and remount on dry land, and cannot dismount over open water', () => {
  const f = new Flight(collision)
  assert.equal(f.dismount(), false)
  f.rider = true
  assert.equal(f.dismount(), false)
  f.land()
  for (let i = 0; i < 180; i++) f.tick(1 / 60, noKeys, 0, 0)
  assert.ok(f.dismount() && f.foot)
  const start = f.pos.clone()
  for (let i = 0; i < 30; i++) f.tick(1 / 60, new Set(['KeyW']), 0, 0)
  assert.ok(f.pos.z < start.z - 2)
  assert.ok(f.dismount() && !f.foot && !f.grounded)
  f.jumpTo('sea')
  f.land()
  for (let i = 0; i < 180; i++) f.tick(1 / 60, noKeys, 0, 0)
  assert.ok(f.grounded && !f.dismount())
})

test('Palace curtains block forward flight, but opening the gate gives a navigable throat', () => {
  const scene = new Collision(land)
  for (const b of scene.list.filter(building => building.kind === 'palace')) {
    const f = new Flight(scene)
    f.pos.set(b.x, b.y + 11, b.z + 100)
    f.yaw = 0
    for (let i = 0; i < 120; i++) f.tick(1 / 60, boost, 0, 0)
    assert.ok(f.pos.z >= b.z + 76)
    assert.equal(f.pos.y, b.y + 11)
    b.broken = true
    for (let i = 0; i < 120 && f.pos.z > b.z + 50; i++) f.tick(1 / 60, boost, 0, 0)
    assert.ok(f.pos.z <= b.z + 50)
    assert.ok(f.pos.y < b.y + 20)
    assert.ok(scene.at(b.x + 82, b.z + 30) >= b.y + 35)
  }
})

// Cull triangles outside the exit plane. The full mesh remains the fallback
// for any segment that also moves east or west before clearing the masonry.
function section(mesh: Mesh, at: number) {
  const x = at - mesh.position.x
  const p = mesh.geometry.getAttribute('position'),
    index = mesh.geometry.index!
  const hits: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i),
      b = index.getX(i + 1),
      c = index.getX(i + 2)
    const ax = p.getX(a),
      bx = p.getX(b),
      cx = p.getX(c)
    if (Math.min(ax, bx, cx) <= x && Math.max(ax, bx, cx) >= x) hits.push(a, b, c)
  }
  const subset = new Mesh(new BufferGeometry().setAttribute('position', p).setIndex(hits), mesh.material)
  subset.position.copy(mesh.position)
  subset.updateMatrixWorld()
  return subset
}

// Check each segment against actual masonry as well as the analytic proxy.
function auditPath(start: Vector3, walls: Collision, masonry?: Mesh) {
  const ray = new Raycaster()
  const slice = masonry && section(masonry, start.x)
  const previous = mapCamera(start, 0, walls)
  assert.ok(previous.distanceTo(start) < 0.001)
  const n = 2400
  for (let frame = 1; frame <= n; frame++) {
    const p = mapCamera(start, frame / n, walls)
    const length = previous.distanceTo(p)
    assert.ok(length < 6, 'map camera discontinuity of ' + length.toFixed(2) + ' m at ' + frame / n)
    assert.ok(p.y >= walls.at(p.x, p.z, p.y) + 0.5)
    if (masonry && previous.y < masonry.position.y + 130 && length > 1e-7) {
      ray.ray.origin.copy(previous)
      ray.ray.direction.subVectors(p, previous).normalize()
      ray.far = length
      const target = slice && previous.x === start.x && p.x === start.x ? slice : masonry
      assert.equal(ray.intersectObject(target, false).length, 0, 'camera segment crossed masonry')
    }
    previous.copy(p)
  }
  assert.ok(previous.distanceTo(new Vector3(0, 6000, 0)) < 0.001)
}

test('Map ascent from water, desert, every site, every perch and near both palace walls clears the terrain', () => {
  auditPath(new Vector3(sites.sea[0], 35, sites.sea[1]), collision)
  const f = new Flight(collision)
  auditPath(f.pos, collision)
  for (const site of Object.keys(sites) as Site[]) {
    f.jumpTo(site)
    auditPath(f.pos, collision)
  }
  for (const b of collision.perches) auditPath(new Vector3(b.x, perchY(b) + 3, b.z), collision)
  for (const b of collision.list.filter(b => b.kind === 'palace')) {
    auditPath(new Vector3(b.x + 87, b.y + 3, b.z + 30), collision)
    auditPath(new Vector3(b.x - 49, b.y + 115, b.z - 44), collision)
    const anchor = new Vector3(b.x + 92, b.y + 12, b.z + 30)
    const chase = collision.camera(anchor, new Vector3(b.x + 66, b.y + 17, b.z + 30))
    assert.ok(chase.x > b.x + 86 && chase.x <= anchor.x)
  }
})

test('The map camera exits the bridge before rising through the cloud layer', () => {
  const stone = new Mason(0)
  bridge(stone)
  const mesh = stone.mesh('bridge')
  mesh.position.set(sites.bridge[0], 0, sites.bridge[1])
  mesh.updateMatrixWorld()
  for (const x of arches)
    for (const dz of [-7.6, 0, 7.6]) {
      auditPath(new Vector3(x, 20, sites.bridge[1] + dz), collision, mesh)
    }
})

test('The map camera exits a breached gate before ascending past the royal palace', () => {
  const scene = new Collision(land)
  const stone = new Mason(0)
  palace(stone, new Mason(0), new Mason(0))
  const mesh = stone.mesh('palace')
  for (const b of scene.list.filter(b => b.kind === 'palace')) {
    b.broken = true
    mesh.position.set(b.x, b.y, b.z)
    mesh.updateMatrixWorld()
    for (const dz of [60, 71, 77.4]) {
      auditPath(new Vector3(b.x, b.y + 11, b.z + dz), scene, mesh)
    }
  }
})
