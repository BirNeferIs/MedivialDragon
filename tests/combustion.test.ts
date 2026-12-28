import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, InstancedMesh, PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu'
import { Heightfield } from '../src/land'
import { Collision, Flight, villageFootprints } from '../src/flight'
import { Realm } from '../src/realm'
import { Combat } from '../src/combat'
import { Journey } from '../src/journey'
import { checkpoint, restorePosition } from '../src/checkpoint'
import { Collapse, combustible, layout, travel } from '../src/combustion/fracture'
import { Scorch } from '../src/combustion/surface'
import type { FX } from '../src/effects-api'
import type { GameAudio } from '../src/audio-api'

const land = new Heightfield()
const silent: GameAudio = { start() {}, configure() {}, play() {}, update() {} }
const fx: FX = {
  root: new Group(),
  burst() {},
  patch() {
    return new Group()
  },
  removePatch() {},
  update() {},
  prewarm() {},
}

function setup() {
  const collision = new Collision(land)
  const realm = new Realm(collision)
  const player = new Flight(collision)
  const c = new Combat(realm, player, fx, silent, new Journey(false), () => {})
  const b = collision.list.find(b => b.kind === 'house')!
  const point = new Vector3(b.x, b.y + 4, b.z + 1.4)
  player.pos.copy(point).add(new Vector3(2, 20, 34))
  const camera = new PerspectiveCamera(60, 1, 0.2, 6000)
  camera.position.copy(player.pos)
  camera.lookAt(point)
  camera.updateMatrixWorld()
  function hit(ice = false) {
    assert.ok(c.aim(camera, new Vector2()))
    c.breathe(ice)
    c.update(0.2)
  }
  const run = (seconds: number) => {
    const n = Math.ceil(seconds * 60)
    for (let i = 0; i < n; i++) c.update(seconds / n)
  }
  return { collision, realm, player, c, b, point, hit, run }
}

test('Fire follows the real point of contact and the north wind across all LODs without tinting the neighbouring home', () => {
  const { b, c, realm, collision, hit, run } = setup()
  const g = realm.structures.get(b)!
  const other = collision.list.find(p => p !== b && p.kind === b.kind)!
  const shared = realm.structures.get(other)!.getObjectByName('house-shell') as Mesh
  const original = shared.material
  hit()
  const state = c.combustion.status(b)!
  assert.equal(state.phase, 'char')
  assert.equal(shared.material, original)
  let lods = 0
  g.traverse(m => {
    if (!(m instanceof Mesh) || m.name !== 'house-shell') return
    assert.notEqual(m.material, original)
    assert.equal(m.userData.burnOrigin.x, c.target.x)
    assert.equal(m.userData.burnOrigin.z, c.target.z)
    assert.equal(m.userData.burnOrigin.y, c.target.y)
    lods++
  })
  assert.equal(lods, 3)
  assert.ok(
    travel(c.target, c.target.clone().add(new Vector3(0, 0, 4))) <
      travel(c.target, c.target.clone().add(new Vector3(0, 0, -4))),
  )
  run(1.85)
  const hot = c.combustion.status(b)!
  assert.equal(hot.phase, 'glow')
  assert.ok(hot.reach > state.reach && hot.integrity < state.integrity)
  assert.ok(c.fires.some(f => f.pos.distanceTo(c.target) < 0.12))
  assert.equal(b.broken, false)
  c.reset()
  assert.equal(c.combustion.status(b), null)
  assert.equal((g.getObjectByName('house-shell') as Mesh).material, original)
  assert.equal(c.combustion.root.parent, c.root)
})

test('Fractures remove the roof collision and obstruction, leave smoke and ash, then restore a cool walkable ruin from a checkpoint', () => {
  const { b, c, realm, collision, player, hit, run } = setup()
  const before = villageFootprints(collision.list).length
  const g = realm.structures.get(b)!
  hit()
  run(5.43)
  assert.equal(c.combustion.status(b)?.phase, 'collapse')
  assert.ok(b.broken)
  assert.equal(g.getObjectByName('architecture-lod')!.visible, false)
  assert.equal(g.getObjectByName('ruin')!.visible, true)
  assert.equal(collision.at(b.x, b.z), land.floor(b.x, b.z))
  assert.equal(villageFootprints(collision.list).length, before - 1)
  assert.ok(c.root.getObjectByName('Falling masonry'))
  run(2.55)
  assert.equal(c.combustion.status(b)?.phase, 'ash')
  assert.ok(c.root.getObjectByName('Dağıntı tüstüsü')!.visible)
  const ash = c.root.getObjectByName('Kül ləçəkləri') as InstancedMesh
  assert.ok(ash.visible && ash.count > 0)
  run(4)
  assert.equal(c.root.getObjectByName('Falling masonry'), undefined)
  assert.ok(c.root.getObjectByName('Dağıntı tüstüsü')!.visible)
  const saved = checkpoint(player, 128, 42, null)
  realm.breakStructure(b, false)
  assert.equal(g.getObjectByName('ruin')!.visible, false)
  c.reset()
  restorePosition(player, realm, saved)
  assert.equal(g.getObjectByName('ruin')!.visible, true)
  assert.equal(g.getObjectByName('architecture-lod')!.visible, false)
  assert.equal(c.combustion.status(b), null)
  assert.equal(ash.visible, false)
})

test('Glacies quenches a burning building, thawing it does not restart a stale timer, cooled rubble stays broken', () => {
  const { b, c, hit, run } = setup()
  hit()
  run(1.43)
  hit(true)
  assert.equal(c.combustion.status(b), null)
  assert.ok(c.hidden)
  hit()
  run(8)
  assert.equal(b.broken, false)
  assert.equal(c.combustion.status(b), null)
  hit()
  run(6.4)
  assert.ok(b.broken)
  assert.ok(c.combustion.coolAsh(new Vector3(b.x, b.y, b.z), 15))
  assert.ok(c.combustion.status(b)?.quenched)
  run(5.1)
  assert.equal(c.combustion.status(b), null)
  assert.equal(b.broken, true)
})

test('Every destructible type fractures along separate mortar and timber groups, while monuments retain their silhouette', () => {
  const { c, collision } = setup()
  const kinds = new Set<string>()
  for (const b of collision.list) {
    if (kinds.has(b.kind)) continue
    kinds.add(b.kind)
    const at = new Vector3(b.x, b.y + 5, b.z + 1)
    if (!combustible(b)) {
      assert.equal(c.combustion.ignite(b, at), false)
      continue
    }
    const { geometry, pieces } = layout(b.kind)
    assert.ok(pieces.length > 40)
    assert.equal(pieces.at(-1)!.end, geometry.getAttribute('position').array.length)
    assert.ok(pieces.some(p => p.timber))
    const drop = new Collapse(b, at, new Scorch(at), land.floor)
    const roof = drop.bodies.find(p => p.part.roof && p.part.center.y > 3)
    if (roof) {
      drop.update(roof.release + 0.4, true)
      assert.ok(Math.abs(roof.part.center.y - roof.position.y - 0.5 * 9.81 * 0.4 * 0.4) < 0.001)
    }
    drop.update(2.3, true)
    const vertices = drop.mesh.geometry.getAttribute('position').array
    assert.ok(vertices.every(Number.isFinite))
    assert.notDeepEqual(vertices, geometry.getAttribute('position').array)
    assert.equal(drop.update(6.1, true), false)
    drop.dispose()
  }
  assert.ok(kinds.has('house') && kinds.has('palace') && kinds.has('market'))
})
