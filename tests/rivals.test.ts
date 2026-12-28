import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { Dragon } from '../src/dragon'
import { CaspianRace, start, startYaw } from '../src/race/course'
import { Rivals } from '../src/race/rivals'

test('Three independently skinned racers share the wing textures and stay inside the draw budget', () => {
  const player = new Dragon()
  player.root.position.copy(start)
  player.root.rotation.set(0, startYaw, 0, 'YXZ')
  const web = player.root.getObjectByName('Drake web') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const race = new CaspianRace()
  const rivals = new Rivals(player)
  assert.equal(rivals.root.visible, false)
  race.begin()
  rivals.update(0, 0, race, 2)
  assert.ok(rivals.root.visible)
  const meshes = rivals.root.children as T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>[]
  assert.equal(meshes.length, 3)
  assert.equal(new Set(meshes.map(m => m.skeleton)).size, 3)
  assert.equal(new Set(meshes.map(m => m.material.emissive.getHex())).size, 3)
  for (const mesh of meshes) {
    assert.ok(mesh.visible && mesh.isSkinnedMesh)
    assert.equal(mesh.material.map, web.material.map)
    assert.notEqual(mesh.material, web.material)
    assert.ok(mesh.geometry.index!.count / 3 < 10000)
    assert.ok(mesh.skeleton.bones.length <= 32)
    const { skinIndex, skinWeight } = mesh.geometry.attributes
    for (let v = 0; v < skinWeight.count; v++) {
      let sum = 0
      for (let k = 0; k < 4; k++) {
        assert.ok(skinIndex.getComponent(v, k) < mesh.skeleton.bones.length)
        sum += skinWeight.getComponent(v, k)
      }
      assert.ok(Math.abs(sum - 1) < 1e-5)
    }
  }
  const joints = meshes.flatMap(m =>
    ['R Wrist', 'Neck 1', 'Tail 8', 'Jaw'].map(name => m.getObjectByName(name)!),
  )
  const before = joints.map(j => j.quaternion.clone())
  for (let n = 1; n <= 45; n++) {
    race.step(1 / 60, start)
    rivals.update(1 / 60, n / 60, race, n % 5)
  }
  joints.forEach((j, i) => assert.ok(j.quaternion.angleTo(before[i]) > 1e-5, j.name))
  meshes.forEach((mesh, i) => {
    assert.ok(mesh.position.equals(race.rivals[i].pos))
    assert.equal(mesh.rotation.y, race.rivals[i].yaw)
    assert.equal(mesh.rotation.z, race.rivals[i].bank)
    assert.equal(mesh.castShadow, false)
  })
  race.end()
  rivals.update(0, 0, race, 2)
  assert.equal(rivals.root.visible, false)
})

test('Overtaking cannot put a racer across the saddle or the chase camera', () => {
  const player = { root: new T.Group() } as Dragon
  const race = new CaspianRace()
  const rivals = new Rivals(player)
  race.begin()
  player.root.position.copy(start)
  for (const yaw of [-2.9, 0, 1.57, 5.33]) {
    player.root.rotation.set(0.3, yaw, -0.51, 'YXZ')
    const orbit = new T.Euler(0.3 * 0.52, yaw, -0.51 * 0.26, 'YXZ')
    race.rivals[0].pos.set(1.52, 3.68, 3.31).applyEuler(orbit).add(start)
    race.rivals[1].pos.set(1.05, 10.5, 27).applyEuler(orbit).add(start)
    race.rivals[2].pos.set(24, 0, -2).applyEuler(orbit).add(start)
    rivals.update(0, 1, race, 4)
    assert.deepEqual(
      rivals.root.children.map(o => o.visible),
      [false, false, true],
    )
    assert.deepEqual(
      rivals.root.children.map(o => o.castShadow),
      [false, false, true],
    )
    const mesh = rivals.root.children[0] as T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>
    race.rivals[0].pos.set(14.5, 6.5, 15).applyEuler(orbit).add(start)
    rivals.update(1 / 60, 1, race, 4)
    assert.ok(mesh.visible && mesh.material.opacity > 0 && mesh.material.opacity < 1)
  }
})

test('A low bank raises the inside wing clear of the sea, including the longest wingtip', () => {
  const player = { root: new T.Group() } as Dragon
  const race = new CaspianRace()
  const rivals = new Rivals(player)
  race.begin()
  for (const [i, r] of race.rivals.entries()) {
    r.speed = 45 + i * 11
    r.pos.set((i - 1) * 25, 7.3, -54)
  }
  const meshes = rivals.root.children as T.SkinnedMesh[]
  const p = new T.Vector3()
  const tips = meshes.map(mesh => {
    const { position } = mesh.geometry.attributes
    const outer = []
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getX(i)) > 10) outer.push(i)
    }
    assert.ok(outer.length > 0)
    return outer
  })
  for (let n = 0; n < 90; n++) {
    for (const r of race.rivals) r.bank = n < 45 ? -0.61 : 0.61
    rivals.update(1 / 24, n / 24, race, 0)
    rivals.root.updateMatrixWorld(true)
    for (const [i, m] of meshes.entries()) {
      assert.equal(m.rotation.z, race.rivals[i].bank)
      for (const v of tips[i]) {
        m.getVertexPosition(v, p)
        assert.ok(p.length() < m.boundingSphere!.radius)
        assert.ok(p.applyMatrix4(m.matrixWorld).y > 0)
      }
    }
  }
})
