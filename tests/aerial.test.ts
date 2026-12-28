import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector4 } from 'three/webgpu'
import { vec3 } from 'three/tsl'
import { airColumn } from '../src/aerial'
import { atlasHeight } from '../src/atlas'
import { CloudBank } from '../src/clouds'

test('Marine haze thins continuously and surface weather clears before the map', () => {
  const air = (y: number, dust = 0, steam = 0) => airColumn(new Vector4(), y, dust, steam)
  const sea = air(0)
  assert.ok(sea.x + sea.y > 0.0005)
  assert.ok((sea.x + sea.y) * 35 < 0.03)
  assert.ok(air(0, 1).y > sea.y)
  assert.equal(air(0, 0, 1).w, 1)
  assert.deepEqual(air(550, 0, 1), air(550))
  assert.deepEqual(air(1300, 1), air(1300))
  let previous = air(0, 1, 1)
  for (let y = 1; y <= atlasHeight; y++) {
    const column = air(y, 1, 1)
    assert.ok(column.x > 0 && column.x <= previous.x)
    assert.ok(column.y >= 0 && column.y <= previous.y)
    assert.ok(column.z >= 0 && column.z <= previous.z)
    assert.ok(column.w >= 0 && column.w <= previous.w)
    previous = column
  }
  assert.deepEqual(previous, air(atlasHeight))
  assert.ok(previous.x * atlasHeight < 0.1)
  assert.equal(previous.y, 0)
})

test('The same cloud volume is warmed up, crossed and cleared on every quality tier', () => {
  const bank = new CloudBank(vec3(0, 1, 0), vec3(0.1), vec3(1), vec3(1), vec3(0.5))
  const { mesh } = bank
  const { material } = mesh
  for (let tier = 0; tier <= 4; tier++) {
    bank.update(0, 75, tier)
    assert.equal(mesh.visible, true)
    for (const y of [75, 1100, 1800, 2500, atlasHeight, 2500, 1800, 1100, 75]) {
      bank.update(1, y, tier)
      assert.equal(mesh.visible, y > 1000 && y < 3000)
      assert.equal(mesh.material, material)
    }
  }
})
