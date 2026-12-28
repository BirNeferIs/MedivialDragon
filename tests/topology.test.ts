import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, InstancedMesh, Mesh, Raycaster, Triangle, Vector3 } from 'three/webgpu'
import { bridge, roundTower, squareTower } from '../src/architecture/fortress'
import { Mason } from '../src/architecture/geometry'
import { Collision, bridgeCeiling, mapCamera, perchY } from '../src/flight'
import { HALF, Heightfield, RES, STEP, arches, castles, fields, sites, towers, villages } from '../src/land'
import { Realm } from '../src/realm'
import { Terrain } from '../src/terrain'

const land = new Heightfield()
const collision = new Collision(land)
const levels = [0, 1, 2] as const

test('The entire 4 km square has finite elevation samples and a continuous shoreline', () => {
  assert.equal(HALF * 2, 4000)
  assert.equal(RES * STEP, HALF * 2)
  assert.equal(land.data.length, (RES + 1) ** 2)
  assert.ok(land.data.every(Number.isFinite))
  let crossings = 0
  for (let row = 0; row <= RES; row++) {
    const z = row * STEP - HALF
    for (let i = 0; i < RES; i++) {
      const offset = row * (RES + 1) + i
      const a = land.data[offset],
        b = land.data[offset + 1]
      if (a * b >= 0) continue
      const x = (i + a / (a - b)) * STEP - HALF
      assert.ok(Math.abs(land.ground(x, z)) < 1e-7)
      assert.ok(land.floor(x, z) >= 0)
      crossings++
    }
  }
  assert.ok(crossings > 0)
})

test('Each rendered terrain triangle covers a unique half-cell and agrees with collision heights', () => {
  const terrain = new Terrain(land)
  const seen = new Uint8Array(RES * RES * 2)
  const normalGrid = new Float32Array(land.data.length * 3)
  let seamVertices = 0
  for (const chunk of terrain.root.children) {
    if (!(chunk instanceof Mesh) || !chunk.name.startsWith('Barxan ')) continue
    const g = chunk.geometry
    const p = g.getAttribute('position'),
      normals = g.getAttribute('normal')
    const index = g.index
    assert.ok(index)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i)
      const col = (x + HALF) / STEP,
        row = (z + HALF) / STEP
      assert.ok(Number.isInteger(col) && col >= 0 && col <= RES)
      assert.ok(Number.isInteger(row) && row >= 0 && row <= RES)
      const offset = row * (RES + 1) + col
      assert.equal(p.getY(i), land.data[offset])
      const nx = normals.getX(i),
        ny = normals.getY(i),
        nz = normals.getZ(i)
      assert.ok(ny > 0 && Math.abs(nx * nx + ny * ny + nz * nz - 1) < 1e-5)
      if (normalGrid[3 * offset + 1]) {
        assert.equal(nx, normalGrid[3 * offset])
        assert.equal(ny, normalGrid[3 * offset + 1])
        assert.equal(nz, normalGrid[3 * offset + 2])
        seamVertices++
      }
      normalGrid[3 * offset] = nx
      normalGrid[3 * offset + 1] = ny
      normalGrid[3 * offset + 2] = nz
    }
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2)
      const ax = p.getX(a),
        bx = p.getX(b),
        cx = p.getX(c)
      const az = p.getZ(a),
        bz = p.getZ(b),
        cz = p.getZ(c)
      // Signed projected area proves upward winding and rejects zero-area faces.
      assert.equal((bz - az) * (cx - ax) - (bx - ax) * (cz - az), STEP * STEP)
      const x = (ax + bx + cx) / 3,
        z = (az + bz + cz) / 3
      const u = (x + HALF) / STEP,
        v = (z + HALF) / STEP
      const col = Math.floor(u),
        row = Math.floor(v)
      const side = Number(u - col + v - row > 1)
      const cell = 2 * (row * RES + col) + side
      assert.equal(seen[cell], 0)
      seen[cell] = 1
      const renderedY = (p.getY(a) + p.getY(b) + p.getY(c)) / 3
      assert.ok(Math.abs(land.ground(x, z) - renderedY) < 1e-6)
    }
  }
  assert.ok(seamVertices > 0)
  assert.ok(seen.every(n => n === 1))
})

test('The model and collision envelope leave five full wingspan corridors in every bridge LOD', () => {
  assert.equal(new Set(arches).size, 5)
  const [bridgeX, bridgeZ] = sites.bridge
  // Allow 30 m width for the 28 m outstretched wings, with clearance
  // above and below the keel at a 20 m flight altitude.
  const corridors = arches.map(
    x => new Box3(new Vector3(x - bridgeX - 15, 10, -20), new Vector3(x - bridgeX + 15, 30, 20)),
  )
  for (const level of levels) {
    const masonry = new Mason(level)
    bridge(masonry)
    const geometry = masonry.mesh('bridge').geometry
    const index = geometry.index!
    const position = geometry.getAttribute('position')
    const triangle = new Triangle()
    assert.ok(index.count > 0)
    for (let i = 0; i < index.count; i += 3) {
      triangle.a.fromBufferAttribute(position, index.getX(i))
      triangle.b.fromBufferAttribute(position, index.getX(i + 1))
      triangle.c.fromBufferAttribute(position, index.getX(i + 2))
      for (const corridor of corridors) assert.equal(corridor.intersectsTriangle(triangle), false)
    }
  }
  for (const center of arches) {
    for (let x = center - 15; x <= center + 15; x++) {
      assert.ok(bridgeCeiling(x) > 30)
      for (let z = bridgeZ - 20; z <= bridgeZ + 20; z++) {
        assert.ok(collision.at(x, z, 30) < 10)
      }
    }
    assert.ok(collision.at(center, bridgeZ) >= 50)
    assert.ok(collision.at(center + 32, bridgeZ, 20) >= 50)
  }
})

test('Tower foundations are level and perch sockets sit on the actual roof meshes at every LOD', () => {
  assert.equal(collision.perches.length, towers.length)
  for (const site of towers) {
    const b = collision.perches.find(t => t.site === site)!
    const [x, z, y] = sites[site]
    assert.equal(b.y, y, site)
    if (b.kind === 'round') {
      for (const radius of [8.7, 9, 9.06, 9.12, 9.19])
        assert.equal(collision.at(x + radius, z), perchY(b), site + ' cornice')
    }
    for (const dx of [-9, 0, 9])
      for (const dz of [-9, 0, 9]) {
        assert.equal(land.floor(x + dx, z + dz), y, site)
      }
    for (const level of levels) {
      const model = new Mason(level),
        teeth = new Mason(level)
      if (b.kind === 'round') roundTower(model, teeth, site === 'nardaran', site === 'mardakanRound' ? 22 : 25)
      else squareTower(model, teeth)
      const roof = model.mesh('roof')
      roof.position.set(x, y, z)
      roof.updateMatrixWorld()
      for (const dx of [-1, 0, 1]) {
        const ray = new Raycaster(new Vector3(x + dx, y + 50, z), new Vector3(0, -1, 0))
        const hit = ray.intersectObject(roof)[0]
        assert.ok(hit, site)
        assert.ok(Math.abs(hit.point.y - perchY(b)) < 1e-5, site)
        assert.ok(Math.abs(hit.point.y - collision.at(x + dx, z)) < 1e-5, site)
      }
    }
  }
})

test('Map markers, both castle foundations and field and village pads match their declared elevations', () => {
  for (const [name, [x, z, height]] of Object.entries(sites)) {
    assert.ok(Math.abs(land.floor(x, z) - height) < 1e-5, name)
  }
  for (const site of castles) {
    const [x, z, height] = sites[site]
    for (let dx = -95; dx <= 95; dx++)
      for (let dz = -73; dz <= 78; dz++) {
        assert.ok(Math.abs(land.floor(x + dx, z + dz) - height) < 1e-5, site)
      }
  }
  for (const [x, z, height] of [...fields, ...villages]) {
    for (const dx of [-50, 0, 50])
      for (const dz of [-42, 0, 42]) {
        assert.ok(Math.abs(land.floor(x + dx, z + dz) - height) < 1e-5)
      }
  }
})

test('Village routes detour through walkable portals, then open up after a building collapses', () => {
  const world = new Realm(new Collision(land))
  const [x, z, y] = villages[0]
  const from = new Vector3(x - 22, y, z + 23),
    to = new Vector3(x - 22, y, z + 55)
  const nav = world.life.villages[0]
  assert.equal(nav.clear(from, to), false)
  const path = nav.route(from, to)
  assert.ok(path.length > 1)
  assert.deepEqual(path[path.length - 1], to)
  let previous = from
  for (const p of path) {
    assert.ok(nav.clear(previous, p))
    for (let i = 0; i <= 50; i++) {
      const q = previous.clone().lerp(p, i / 50)
      assert.equal(world.collision.at(q.x, q.z), y)
    }
    previous = p
  }
  world.breakStructure(world.collision.list.find(b => b.x === x - 22 && b.z === z + 39)!)
  assert.deepEqual(world.life.villages[0].route(from, to), [to])
})

test('Caspian patrols, caravan routes, field crops and oil wells respect ground and structure elevation', () => {
  const realm = new Realm(collision)
  const { actors } = realm.life
  const origin = new Map(actors.map(a => [a, a.root.position.clone()]))
  const kinds = new Set(actors.map(a => a.kind))
  assert.equal(kinds.size, 10)
  assert.equal(new Set(collision.list.map(b => b.kind)).size, 13)
  for (const a of actors) {
    const { x, y, z } = a.root.position
    assert.ok(Math.abs(collision.at(x, z, y) - y) < 1e-5, a.kind)
  }
  for (const [x, z] of [sites.balaxani, sites.suraxani]) {
    assert.ok(actors.some(a => a.kind === 'well' && a.root.position.x === x && a.root.position.z === z))
  }
  assert.ok(realm.eternal.length > 0)
  for (const { pos: p } of realm.eternal) assert.equal(p.y, land.floor(p.x, p.z))

  // 525 s covers a complete 155 m-radius sinusoidal caravan patrol
  // at walking pace and the longer of the naval patrol periods.
  const far = new Vector3(0, 1000, 0)
  const travelled = new Set<string>()
  const movers = actors.filter(a => ['ship', 'camel', 'cart', 'villager'].includes(a.kind))
  for (let tick = 0; tick < 2100; tick++) {
    realm.life.update(0.25, tick / 4, far, true, () => assert.fail('shot fired into empty sky'))
    for (const a of movers) {
      const p = a.root.position
      if (p.distanceToSquared(origin.get(a)!) > 1) travelled.add(a.kind)
      if (a.kind === 'ship') {
        for (const dz of [-16, 0, 16]) {
          assert.ok(land.ground(p.x, p.z + dz) < -1, 'ship ran aground')
        }
      } else {
        assert.ok(land.ground(p.x, p.z) >= 0, a.kind)
        assert.ok(Math.abs(collision.at(p.x, p.z, p.y) - p.y) < 0.01, a.kind)
      }
    }
  }
  assert.deepEqual(travelled, new Set(['ship', 'camel', 'cart', 'villager']))
})

test('Villagers stay out of solid buildings while fleeing approaching dragons', () => {
  const realm = new Realm(collision)
  const villagers = realm.life.actors.filter(a => a.kind === 'villager')
  assert.ok(villagers.length >= villages.length)
  let tick = 0
  for (const [x, z, y] of villages) {
    for (let frame = 0; frame < 420; frame++) {
      const angle = frame / 65
      const threat = new Vector3(x + 20 * Math.cos(angle), y + 2, z + 17 + 20 * Math.sin(angle))
      realm.life.update(0.1, tick++ / 10, threat, false, () => {})
      for (const a of villagers) {
        const p = a.root.position
        assert.equal(collision.at(p.x, p.z, p.y), p.y)
        assert.equal(land.floor(p.x, p.z), p.y)
      }
    }
  }
})

test('The lair camera retreats from under the rocky arch before ascending', () => {
  const realm = new Realm(collision)
  const cave = realm.root.children.find(group => group.position.equals(realm.lair))
  assert.ok(cave)
  const stones = cave.children.find(o => o instanceof InstancedMesh)
  assert.ok(stones)
  cave.updateMatrixWorld()
  const [x, z, height] = sites.lair
  const ray = new Raycaster()
  for (const [dx, dy, dz] of [
    [0, 10, 0],
    [-4, 8, 0],
    [4, 8, 0],
    [0, 10, 14],
  ]) {
    const start = new Vector3(x + dx, height + dy, z + dz)
    let previous = mapCamera(start, 0, collision)
    assert.ok(start.distanceTo(previous) < 0.001)
    for (let i = 1; i <= 720; i++) {
      const p = mapCamera(start, i / 720, collision)
      if (previous.y < height + 40) {
        ray.ray.origin.copy(previous)
        ray.ray.direction.subVectors(p, previous).normalize()
        ray.far = p.distanceTo(previous)
        assert.equal(ray.intersectObject(stones).length, 0, 'the camera crossed the cave roof')
      }
      previous = p
    }
    assert.ok(previous.distanceTo(new Vector3(0, 6000, 0)) < 0.001)
  }
})
