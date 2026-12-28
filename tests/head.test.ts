import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Raycaster, SkinnedMesh, Vector2, Vector3 } from 'three/webgpu'
import { Chase } from '../src/chase'
import { Dragon, type DragonState } from '../src/dragon'
import { Collision, Flight } from '../src/flight'
import { Heightfield } from '../src/land'

const idle: DragonState = {
  time: 0,
  grounded: false,
  walking: false,
  rider: true,
  ice: false,
  speed: 0,
  pitch: 0,
  bank: 0,
  attack: 0,
  shot: 0,
  breathing: false,
}

test('Both crowns leave the mounted portrait reticle clear when breath starts', () => {
  const dragon = new Dragon()
  const flight = new Flight(new Collision(new Heightfield()))
  flight.rider = true
  dragon.root.position.copy(flight.pos)
  const camera = new PerspectiveCamera(58, 0.5, 0.28, 20000)
  const aim = new Vector2(0, -0.095)
  const probe = new Raycaster()
  for (const ice of [false, true]) {
    const chase = new Chase()
    const crown = dragon.root.getObjectByName(ice ? 'Drake crystal' : 'Drake horn')!
    for (let i = 0; i < 10; i++) {
      const dt = i ? 1 / 30 : 0
      const breathing = i >= 5
      chase.update(camera, flight, dt, aim, 200, breathing, false)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      dragon.update(dt, { ...idle, time: i / 30, ice, breathing, aim })
      dragon.root.updateMatrixWorld(true)
      assert.ok(crown.visible)
      probe.setFromCamera(aim, camera)
      assert.equal(probe.intersectObject(crown, false).length, 0, crown.name + ' at ' + i)
    }
  }
})

test('The lower fangs swing clear of the breath origin while upper fangs stay with the skull', () => {
  const dragon = new Dragon()
  const teeth = dragon.root.getObjectByName('Drake tooth') as SkinnedMesh
  const skull = dragon.root.getObjectByName('Occiput')!
  const { position, skinIndex } = teeth.geometry.attributes
  const vertex = new Vector3()
  const measure = (breathing: boolean) => {
    dragon.update(0, { ...idle, breathing })
    dragon.root.updateMatrixWorld(true)
    let top = Infinity,
      bottom = -Infinity
    for (let i = 0; i < position.count; i++) {
      if (position.getZ(i) > -7.32) continue
      teeth.getVertexPosition(i, vertex).applyMatrix4(teeth.matrixWorld)
      skull.worldToLocal(vertex)
      const bone = dragon.skeleton.bones[skinIndex.getX(i)]
      if (bone === skull) top = Math.min(top, vertex.y)
      if (bone.name === 'Jaw') bottom = Math.max(bottom, vertex.y)
    }
    return { top, bottom }
  }
  const closed = measure(false),
    open = measure(true)
  assert.ok(Math.abs(closed.top - open.top) < 1e-5)
  assert.ok(closed.bottom - open.bottom > 0.55)
  assert.ok(open.bottom < dragon.mouth.position.y && open.top > dragon.mouth.position.y)
})
