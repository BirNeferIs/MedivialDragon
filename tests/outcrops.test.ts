import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Matrix4, Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { Collision, Flight } from '../src/flight'
import { HALF, Heightfield, RES, STEP, sites, arches } from '../src/land'
import { Terrain } from '../src/terrain'
import { Outcrops } from '../src/geography/outcrops'

const land = new Heightfield()
const terrain = new Terrain(land)
const rocks = new Outcrops(terrain.rocks, land)
const collision = new Collision(land, rocks)

test('The western backdrop matches the flight mesh in height, UV and color at the common border', () => {
  const g = (terrain.root.getObjectByName('Qərb silsiləsi') as Mesh).geometry
  const attr = g.getAttribute('position')
  const seam = new Map<number, number>()
  for (let i = 0; i < attr.count; i++) {
    if (attr.getX(i) === -HALF) seam.set(attr.getZ(i), i)
  }
  for (let j = 0; j <= RES; j++) {
    const z = -HALF + STEP * j
    const i = seam.get(z)
    assert.ok(i !== undefined)
    const cz = Math.min(7, Math.floor(j / 80))
    const sector = (terrain.root.getObjectByName('Barxan 0 ' + cz) as Mesh).geometry
    const a = 81 * (j - 80 * cz)
    for (const name of ['position', 'uv', 'normal', 'color']) {
      const left = g.getAttribute(name),
        right = sector.getAttribute(name)
      assert.ok(Math.abs(left.getX(i) - right.getX(a)) < 1e-5, name + ' x at ' + z)
      assert.ok(Math.abs(left.getY(i) - right.getY(a)) < 1e-5, name + ' y at ' + z)
      if (name !== 'uv') assert.ok(Math.abs(left.getZ(i) - right.getZ(a)) < 1e-5, name + ' z at ' + z)
    }
  }
})

test('Rock contact uses the same transformed triangles as rendered cliffs, including overlapping stones', () => {
  const mesh = terrain.rocks
  const m = new Matrix4(),
    centre = new Vector3(),
    ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  mesh.updateMatrixWorld()
  let checks = 0,
    landings = 0
  assert.ok(rocks.count > 1000)
  for (let i = 0; i < mesh.count; i += 11) {
    mesh.getMatrixAt(i, m)
    centre.setFromMatrixPosition(m)
    const x = centre.x + 0.05,
      z = centre.z - 0.1
    const ground = land.floor(x, z)
    ray.ray.origin.set(x, 650, z)
    const top = ray.intersectObject(mesh, false)[0]?.point.y ?? -Infinity
    if (top < ground + 0.8) continue
    const surface = collision.surface(x, z)
    assert.ok(Math.abs(surface - top) < 0.0001, 'instance ' + i + ' actual ' + top + ' computed ' + surface)
    checks++
    if (landings >= 12 || surface < 3 || collision.at(x, z) !== surface) continue
    const f = new Flight(collision)
    f.pos.set(x, surface + 16, z)
    f.land()
    if (f.perched) continue
    for (let n = 0; n < 220 && !f.grounded; n++) f.tick(1 / 60, new Set(), 0, 0)
    assert.ok(f.grounded && Math.abs(f.pos.y - surface - 2.5) < 0.0001)
    landings++
  }
  assert.ok(checks >= 25, 'tested ' + checks + ' exposed rock faces')
  assert.equal(landings, 12)
})

test('Approach lanes under the five bridge arches are free of rock contacts', () => {
  const z = sites.bridge[1]
  for (const x of arches)
    for (let dx = -15; dx <= 15; dx += 2)
      for (let dz = -100; dz <= 76; dz += 2) assert.equal(rocks.at(x + dx, z + dz), -Infinity)
})
