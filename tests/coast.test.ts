import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, Matrix4, Mesh, Vector3 } from 'three/webgpu'
import { Collision } from '../src/flight'
import {
  Heightfield,
  coastline,
  fields,
  fleet,
  roads,
  saltDistance,
  sites,
  spawn,
  villages,
  volcanoes,
} from '../src/land'
import { CoastLife } from '../src/life/coast'
import { Flock } from '../src/life/flock'
import { Thicket } from '../src/life/thicket'

const land = new Heightfield()
const collision = new Collision(land)
const origin = new Vector3(spawn.x + 1, 82.5, spawn.z + 26.5)

test('Gulls alternate strokes and glides while banking, with rigid arm and hand lengths', () => {
  const flock = new Flock(collision)
  const gull = flock.root.children[0] as InstancedMesh
  const pose = new Mesh(gull.geometry)
  const p = gull.geometry.attributes.position
  const indices = [0.065, 0.44, 0.888].map(x => {
    for (let j = 0; j < p.count; j++) if (Math.abs(p.getX(j) - x) < 1e-5) return j
    throw new Error('missing wing joint')
  })
  function lengths() {
    const [a, b, c] = indices.map(i => pose.getVertexPosition(i, new Vector3()))
    return [a.distanceTo(b), b.distanceTo(c)]
  }
  const rest = lengths()
  const matrix = new Matrix4(),
    prev = new Vector3(),
    now = new Vector3(),
    forward = new Vector3()
  let beats = 0,
    gliding = 0,
    pass = Infinity,
    bank = 0
  for (let f = 0; f < 610; f++) {
    flock.update(f / 60, origin, 2)
    assert.ok(gull.count >= 3)
    gull.getMatrixAt(0, matrix)
    gull.getMorphAt(0, pose)
    now.setFromMatrixPosition(matrix)
    forward.setFromMatrixColumn(matrix, 2).normalize()
    if (f) assert.ok(forward.dot(prev.subVectors(now, prev).normalize()) > 0.96)
    prev.copy(now)
    pass = Math.min(pass, now.distanceTo(origin))
    bank = Math.max(bank, Math.abs(matrix.elements[1]))
    const [upper, , hand] = pose.morphTargetInfluences!
    if (upper > 0.52 && hand < 0) beats++
    if (Math.abs(upper - 0.19) < 0.08 && Math.abs(hand + 0.16) < 0.04) gliding++
    lengths().forEach((d, i) => assert.ok(Math.abs(d - rest[i]) < 1e-5))
  }
  assert.ok(pass < 53 && bank > 0.1 && beats > 6 && gliding > 85)
})

test('Both flocks clear roofs, cliffs and full patrol lanes, including a stopped ship', () => {
  const flock = new Flock(collision)
  const eye = new Vector3(),
    p = new Vector3(),
    m = new Matrix4()
  const total = [0, 0]
  for (const x of [-910, 30, 930, 1670])
    for (const z of [-734, 0, 706]) {
      eye.set(x, 53, z)
      for (let f = 0; f < 440; f++) {
        flock.update(f / 7, eye, 4)
        for (const [i, batch] of flock.root.children.entries()) {
          assert.ok(batch instanceof InstancedMesh)
          for (let j = 0; j < batch.count; j++) {
            batch.getMatrixAt(j, m)
            p.setFromMatrixPosition(m)
            total[i]++
            assert.ok(p.y > collision.at(p.x, p.z) + 3.4)
            for (const [u, v] of fleet)
              if (Math.abs(p.x - u + 6.5) < 24 && Math.abs(p.z - v) < 146) assert.ok(p.y > 26)
          }
        }
      }
    }
  assert.ok(total.every(n => n > 10000))
})

test('Vegetation sits on the terrain and stays clear of missions, fields, roads and vents', () => {
  const thicket = new Thicket(land)
  const batches = thicket.root.children.filter(m => m instanceof InstancedMesh)
  const p = new Vector3(),
    matrix = new Matrix4(),
    eye = new Vector3()
  const seen = new Set<string>()
  let hill = 0,
    shore = 0
  for (let x = -1830; x <= 1850; x += 275)
    for (let z = -1150; z <= 1250; z += 256) {
      eye.set(x, land.floor(x, z) + 10, z)
      thicket.update(0, eye, 4)
      for (const mesh of batches) {
        assert.ok(mesh.count < mesh.instanceMatrix.count)
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix)
          p.setFromMatrixPosition(matrix)
          const key = p.x + ',' + p.z
          if (seen.has(key)) continue
          seen.add(key)
          assert.ok(Math.abs(land.ground(p.x, p.z) - p.y) < 0.001)
          assert.ok(p.y > 1 && saltDistance(p.x, p.z) > 22)
          assert.equal(collision.at(p.x, p.z), land.floor(p.x, p.z))
          for (const [a, b] of [...fields, ...villages, sites.balaxani, sites.suraxani]) {
            assert.ok(Math.abs(p.x - a) > 76 || Math.abs(p.z - b) > 60)
          }
          assert.ok(Math.abs(p.x - sites.bridge[0]) > 200 || Math.abs(p.z - sites.bridge[1]) > 120)
          for (const [a, b] of roads) assert.ok(Math.abs(p.x - a) > 300 || Math.abs(p.z - b) > 15)
          for (const [a, b, , r] of volcanoes) assert.ok(Math.hypot(p.x - a, p.z - b) > r * 1.4)
          if (p.y > 50) hill++
          if (coastline(p.x, p.z) < 100) shore++
        }
      }
    }
  assert.ok(hill > 450 && shore > 2300)
})

test('Canopy contact follows both terrain triangles and map altitude skips all coastal draws', () => {
  const coast = new CoastLife(collision)
  const shade = coast.root.getObjectByName('Yulğun kölgəsi') as Mesh
  coast.update(0, origin, 0)
  assert.equal(shade.visible, false)
  coast.update(0, origin, 2)
  assert.ok(shade.visible)
  const {
    index,
    attributes: { position },
    drawRange,
  } = shade.geometry
  const p = new Vector3(),
    v = new Vector3()
  assert.ok(index && drawRange.count > 0)
  for (let j = 0; j < drawRange.count; j += 3) {
    p.setScalar(0)
    for (let k = 0; k < 3; k++) p.add(v.fromBufferAttribute(position, index.getX(j + k)))
    p.divideScalar(3)
    assert.ok(Math.abs(land.ground(p.x, p.z) - p.y) < 0.0001)
  }
  let calls = 0
  coast.root.traverseVisible(m => {
    if (m instanceof Mesh) calls++
  })
  assert.ok(calls > 2 && calls <= 7)
  coast.update(1, new Vector3(0, 6000, 0), 4)
  assert.equal(coast.root.visible, false)
})
