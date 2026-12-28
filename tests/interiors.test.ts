import test from 'node:test'
import assert from 'node:assert/strict'
import { Raycaster, Vector3, Mesh, LOD } from 'three/webgpu'
import { buildStructure } from '../src/architecture'
import { Collision, Flight, mapCamera } from '../src/flight'
import { Heightfield } from '../src/land'
import { checkpoint, restorePosition } from '../src/checkpoint'
import type { Realm } from '../src/realm'

const c = new Collision(new Heightfield())
const room = c.rooms.find(b => b.kind === 'house')!
const inn = c.rooms.find(b => b.kind === 'caravanserai')!

test('A rider can walk from a village lane into the house or inn, resume, and leave', () => {
  for (const b of c.rooms) {
    const house = b.kind === 'house'
    for (const hz of [30, 144]) {
      const f = new Flight(c)
      assert.ok(f.visitOnFoot(b))
      const forward = new Set(['KeyW']),
        reverse = new Set(['KeyS'])
      for (let i = 0; i < hz * (house ? 3 : 6); i++) f.tick(1 / hz, forward, 0, 0)
      assert.ok(Math.abs(f.pos.y - b.y - (house ? 0.13 : 0.21)) < 0.01)
      assert.ok(f.pos.z - b.z < (house ? -2.15 : 2.44))
      assert.ok(f.pos.z - b.z > (house ? -2.54 : 2.16))
      if (house) assert.ok(!f.dismount())
      const arrived = checkpoint(f, 10, 0, null)
      const other = new Flight(c)
      restorePosition(other, {} as Realm, arrived)
      assert.ok(other.foot)
      assert.ok(other.pos.distanceTo(f.pos) < 0.01)
      for (let i = 0; i < hz * (house ? 2.35 : 4.8); i++) other.tick(1 / hz, reverse, 0, 0)
      assert.ok(other.pos.z > b.z + (house ? 8.8 : 25.3))
      assert.ok(other.dismount())
    }
  }
})

test('Doorways and atlas exits stay clear of the actual stone, doors, jars and beams at eye height', () => {
  for (const b of [room, inn]) {
    const model = buildStructure(b.kind, 'shirvan')
    model.updateMatrixWorld()
    const lod = model.getObjectByName('architecture-lod')
    assert.ok(lod instanceof LOD)
    const shell = lod.levels[0].object.getObjectByName(b.kind + '-shell')
    assert.ok(shell instanceof Mesh)
    const positions =
      b.kind === 'house'
        ? [
            [-0.4, -2.3],
            [-0.38, 1.2],
            [5.97, 4.91],
            [-5.04, -4.97],
            [5.7, -1.8],
            [-3.23, -1.91],
            [-2.6, -3],
            [0, 6.54],
          ]
        : [
            [0, 16],
            [3.61, 19.4],
            [-2.6, 22.9],
          ]
    const origin = new Vector3(b.x, b.y, b.z)
    for (const [u, v] of positions) {
      const start = origin.clone().add(new Vector3(u, 1.81, v))
      assert.equal(c.interior(start.x, start.z, start.y), b)
      let prev = start
      for (let i = 0; i <= 80; i++) {
        const p = mapCamera(start, (0.19 * i) / 80, c)
        assert.ok(p.y < b.y + 2.1, 'unexpected rise at ' + p.clone().sub(origin).toArray())
        const delta = p.clone().sub(prev)
        if (delta.length() > 0.0001) {
          const ray = new Raycaster(prev.clone().sub(origin), delta.clone().normalize(), 0, delta.length())
          assert.equal(
            ray.intersectObject(shell, false).length,
            0,
            'wall intersection at ' + p.clone().sub(origin).toArray(),
          )
        }
        prev = p
      }
      assert.ok(prev.z - b.z > (b.kind === 'house' ? 8 : 25))
    }
  }
})
