import test from 'node:test'
import assert from 'node:assert/strict'
import { LOD, Mesh, Raycaster, Vector3 } from 'three/webgpu'
import { buildStructure } from '../src/architecture'
import { stair, stairHeight, basin, eyeHeight } from '../src/architecture/interior'
import { Collision, Flight, mapCamera } from '../src/flight'
import { Heightfield, villages } from '../src/land'

const c = new Collision(new Heightfield())
test('All cistern stairs remain below grade through the complete approach and ascent', () => {
  assert.equal(c.cisterns.length, villages.length)
  for (const b of c.cisterns) {
    const f = new Flight(c)
    assert.ok(f.visitCistern(b))
    for (const down of [true, false]) {
      const keys = new Set([down ? 'KeyW' : 'KeyS'])
      let prev = f.pos.y
      for (let i = 0; i < 60 * 3.5; i++) {
        f.tick(1 / 60, keys, 0, 0)
        assert.ok(Math.abs(f.pos.y - prev) < 0.18)
        assert.ok(down ? f.pos.y <= prev + 0.01 : f.pos.y >= prev - 0.01)
        prev = f.pos.y
      }
      if (down) {
        assert.ok(Math.abs(f.pos.y - b.y - basin) < 0.01)
        assert.ok(f.pos.z - b.z >= stair.stop)
        assert.equal(f.dismount(), false)
        const eye = new Vector3(f.pos.x, b.y + eyeHeight(f.pos.z - b.z), f.pos.z)
        for (let i = 0; i <= 100; i++) {
          const p = mapCamera(eye, i / 100, c)
          assert.ok(p.y >= c.at(p.x, p.z, p.y) + 1.55)
          assert.ok(p.y < 6001)
          if (i <= 15) assert.ok(p.y < b.y + 2.1)
        }
      } else {
        assert.ok(f.pos.z > b.z + 12)
        assert.ok(f.dismount())
      }
    }
    assert.ok(c.at(b.x, b.z, b.y + 13) >= b.y + 8)
    assert.ok(c.at(b.x + 2, b.z, b.y) >= b.y + 8)
    b.broken = true
    assert.equal(f.visitCistern(b), false)
    assert.ok(Math.abs(c.at(b.x, b.z, b.y + basin) - b.y) < 0.015)
    b.broken = false
  }
})

test('All three mesh levels match each physical tread across the width of the stair', () => {
  const model = buildStructure('ovdan', 'shirvan')
  model.updateMatrixWorld()
  const lod = model.getObjectByName('architecture-lod')
  assert.ok(lod instanceof LOD)
  for (const { object } of lod.levels) {
    const shell = object.getObjectByName('ovdan-shell')
    assert.ok(shell instanceof Mesh)
    for (let i = 0; i < stair.count; i++) {
      const z = stair.entry - (i + 0.5) * stair.tread
      const y = stairHeight(z)
      for (const x of [-1.4, 0, 1.4]) {
        const ray = new Raycaster(new Vector3(x, y + 1.76, z), new Vector3(0, -1, 0))
        const pos = ray.intersectObject(shell, false)[0]?.point
        assert.ok(pos && Math.abs(pos.y - y) < 0.015, `Missing stair at ${x},${y},${z}`)
      }
    }
  }
})
