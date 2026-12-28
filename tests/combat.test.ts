import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector2, Vector3 } from 'three/webgpu'
import { Heightfield, sites } from '../src/land'
import { Collision, Flight } from '../src/flight'
import { Realm } from '../src/realm'
import { Combat } from '../src/combat'
import { Journey } from '../src/journey'
import { checkpoint, restorePosition } from '../src/checkpoint'
import type { FX } from '../src/effects-api'
import type { GameAudio } from '../src/audio-api'

const land = new Heightfield()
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
const silent: GameAudio = { start() {}, configure() {}, play() {}, update() {} }
function setup() {
  const collision = new Collision(land)
  const realm = new Realm(collision)
  const player = new Flight(collision)
  const journey = new Journey(false)
  const combat = new Combat(realm, player, fx, silent, journey, () => {})
  const camera = new PerspectiveCamera(60, 1, 0.2, 6000)
  const target = (x: number, z: number, ice: boolean) => {
    const y = land.floor(x, z)
    player.pos.set(x, y + 30, z + 56)
    camera.position.copy(player.pos)
    camera.lookAt(x, y, z)
    camera.updateMatrixWorld()
    assert.ok(combat.aim(camera, new Vector2()))
    combat.breathe(ice)
    combat.update(0.2)
  }
  return { combat, realm, player, journey, target }
}
test('Ramana leaves the opening hover safe and responds when the player flies closer', () => {
  const { player, realm, combat } = setup()
  let shots = 0
  const advance = (t: number) => {
    realm.life.update(1 / 20, t, player.pos, combat.hidden, (from, to) => {
      shots++
      combat.shoot(from, to)
    })
    combat.update(1 / 20)
  }
  for (let i = 1; i <= 20 * 36; i++) advance(i / 20)
  assert.equal(shots, 0)
  assert.equal(player.hp, 100)
  player.pos.z -= 64
  for (let i = 1; i <= 20 * 6; i++) advance(36 + i / 20)
  assert.ok(shots > 0)
  assert.ok(player.hp < 100)
})

test('The eastern city gate opens both arches and preserves the palace objective and sacred sites', () => {
  const { player, realm, combat, journey } = setup()
  const city = realm.collision.list.find(b => b.kind === 'city')!
  const { x, y, z } = city
  player.pos.set(x + 21, y + 10, z + 102)
  assert.ok(realm.collision.at(x + 21, z + 70, y + 9) > y + 20)
  combat.strike()
  assert.equal(city.broken, true)
  for (const off of [0, 21]) assert.ok(realm.collision.at(x + off, z + 70, y + 9) < y + 1)
  assert.ok(!journey.data.accomplished.includes('gate'))
  for (const b of realm.collision.list.filter(
    b => b.kind === 'temple' || b.kind === 'maiden' || b.kind === 'bridge',
  )) {
    realm.breakStructure(b)
    assert.equal(b.broken, false)
  }
})
test('Ignited saffron spreads downwind, then leaves an ash patch on the soil', () => {
  const { combat, realm, target } = setup()
  const [x, z] = sites.saffron
  target(x, z, false)
  for (let i = 0; i < 120; i++) combat.update(1 / 60)
  const crops = realm.life.actors.filter(a => a.kind === 'saffron' && a.root.position.x === x)
  assert.ok(crops.find(a => a.root.position.z === z + 27)?.burning)
  assert.equal(crops.find(a => a.root.position.z === z - 27)?.burning, false)
  for (let i = 0; i < 300; i++) combat.update(1 / 60)
  assert.ok(combat.patches.some(p => p.kind === 'ash'))
})
test('Fire propagates between wells and ice extinguishes them', () => {
  const { combat, realm, journey, target } = setup()
  const [x, z] = sites.balaxani
  const wells = realm.life.actors.filter(
    a => a.kind === 'well' && Math.hypot(a.root.position.x - x, a.root.position.z - z) < 70,
  )
  target(x, z, false)
  assert.equal(wells.filter(a => a.burning).length, 1)
  for (let i = 0; i < 120; i++) combat.update(1 / 60)
  assert.ok(wells.every(a => a.burning))
  assert.equal(journey.data.shards, 3)
  target(x, z, true)
  assert.equal(wells[0].burning, false)
  assert.ok(wells[0].frozen)
  assert.ok(journey.data.accomplished.includes('shock'))
})
test('Sand becomes obsidian, thermal shock clears that patch, no repeated quest farming', () => {
  const { target, combat, journey } = setup()
  for (let i = 0; i < 3; i++) {
    target(0, 310, false)
    assert.equal(combat.patches[0].kind, 'glass')
    target(0, 310, true)
    assert.equal(combat.patches.length, 0)
  }
  assert.deepEqual(journey.data.accomplished, ['shock'])
  assert.equal(journey.data.shards, 3)
})
test('A frozen sea patch supports the knight and thawing it causes a rescue and a finite steam screen', () => {
  const { combat, player, target } = setup()
  target(1520, 680, true)
  assert.equal(combat.patches[0].kind, 'ice')
  const p = combat.patches[0].point
  player.rider = true
  player.pos.set(p.x, 20, p.z)
  player.land()
  for (let i = 0; i < 180; i++) player.tick(1 / 60, new Set(), 0, 0)
  assert.ok(player.dismount() && player.foot)
  const camera = new PerspectiveCamera(60, 1, 0.2, 6000)
  camera.position.set(p.x, 28, p.z + 50)
  camera.lookAt(p)
  camera.updateMatrixWorld()
  assert.ok(combat.aim(camera, new Vector2()))
  combat.breathe(false)
  combat.update(0.2)
  assert.ok(combat.hidden)
  player.tick(1 / 60, new Set(), 0, 0)
  assert.equal(player.foot, false)
  assert.equal(player.grounded, false)
  assert.equal(combat.patches.length, 0)
  for (let i = 0; i < 600; i++) combat.update(1 / 60)
  assert.equal(combat.hidden, false)
})
test('Shield upgrade reduces damage from an actual ballista projectile', () => {
  const { combat, player, journey } = setup()
  const fire = () => {
    combat.shoot(player.pos.clone().add(new Vector3(0, 0, -52)), player.pos.clone())
    for (let i = 0; i < 80; i++) combat.update(1 / 60)
  }
  player.rider = true
  fire()
  assert.equal(player.hp, 87)
  journey.reward('steam')
  assert.ok(journey.buy('armor'))
  fire()
  assert.equal(player.hp, 77)
})
test('A stone wall stops a nafta bolt even on long frames, and opening the route exposes the rider', () => {
  const { player, realm, combat } = setup()
  const b = realm.collision.list.find(b => b.kind === 'house')!
  player.pos.set(b.x, b.y + 3, b.z + 15)
  const fire = () => {
    combat.shoot(new Vector3(b.x, b.y + 3, b.z - 15), player.pos.clone())
    for (let i = 0; i < 8; i++) combat.update(0.06)
  }
  fire()
  assert.equal(player.hp, 100)
  realm.breakStructure(b)
  fire()
  assert.equal(player.hp, 84)
})
test('Each upgrade has a cost, a level cap and a single unlock reward', () => {
  const j = new Journey(false)
  assert.equal(j.buy('plasma'), false)
  for (const e of ['gate', 'rampart', 'steam', 'ship', 'shock', 'burn'] as const) j.reward(e)
  assert.equal(j.step, 6)
  assert.ok(j.buy('plasma'))
  assert.ok(j.buy('plasma'))
  assert.ok(!j.buy('plasma'))
  assert.equal(j.data.shards, 13)
  assert.equal(j.data.plasma, 2)
  assert.equal(j.step, -1)
})
test('Shattering a frozen forge removes its walls and fire, even after a LOD update', () => {
  const { target, realm, player, combat } = setup()
  const b = realm.collision.list.find(b => b.kind === 'forge')!
  const lights = realm.torches.length
  assert.equal(realm.collision.at(b.x, b.z), b.y + 6)
  target(b.x, b.z, true)
  player.pos.set(b.x, b.y + 12, b.z + 5)
  combat.strike()
  assert.ok(b.broken)
  realm.update(1, player.pos, 2)
  const g = realm.structures.get(b)!
  assert.equal(g.getObjectByName('architecture-lod')!.visible, false)
  assert.equal(g.getObjectByName('ruin')!.visible, true)
  assert.equal(realm.torches.length, lights - 1)
  assert.equal(realm.collision.at(b.x, b.z), b.y)
  realm.breakStructure(b, false)
  assert.equal(realm.torches.length, lights)
  assert.equal(realm.collision.at(b.x, b.z), b.y + 6)
})
test('The Ramana objective remains possible if the parapet was already crushed', () => {
  const { realm, player, combat, journey } = setup()
  for (const name of ['nardaran', 'ramana'] as const) {
    const tower = realm.collision.perches.find(b => b.site === name)!
    realm.breakStructure(tower)
    player.jumpTo(name)
    player.land()
    for (let i = 0; i < 190; i++) player.tick(1 / 60, new Set(), 0, 0)
    combat.strike()
    assert.equal(journey.data.accomplished.includes('rampart'), name === 'ramana')
    for (let i = 0; i < 60; i++) combat.update(1 / 60)
  }
})
test('Restore a mounted perch, broken gate, clock and waypoint without transient combat state', () => {
  const { player, realm } = setup()
  realm.breakStructure(realm.collision.list.find(b => b.site === 'palace')!)
  player.rider = true
  player.jumpTo('ramana')
  player.land()
  for (let i = 0; i < 210; i++) player.tick(1 / 60, new Set(), 0, 0)
  const marker = new Vector3(-380, 18, 520)
  const state = checkpoint(player, 50, 495, marker)
  const next = setup()
  const saved = restorePosition(next.player, next.realm, JSON.parse(JSON.stringify(state)))!
  assert.equal(saved.time, 50)
  assert.equal(saved.sunset, 165)
  assert.deepEqual(saved.marker, marker)
  assert.ok(next.player.rider && next.player.grounded)
  assert.equal(next.player.perched?.site, 'ramana')
  assert.ok(next.realm.collision.list.find(b => b.site === 'palace')?.broken)
  assert.deepEqual(next.player.pos, player.pos)
  assert.equal(restorePosition(next.player, next.realm, { ...state, position: [Infinity, 0, 0] }), undefined)
})
test('A checkpoint over expired ice remounts the rider in safe air', () => {
  const { player, realm } = setup()
  const state = checkpoint(player, 0, 0, null)
  state.position = [1770, 0, 400]
  state.foot = state.grounded = state.rider = true
  restorePosition(player, realm, state)
  assert.equal(player.rider, true)
  assert.equal(player.foot, false)
  assert.equal(player.grounded, false)
  assert.ok(player.pos.y >= 2.5)
})

test('V1 saves move horseback progress, historic gates, ruined houses and waypoints to the new map', () => {
  const { player, realm } = setup()
  const oldState = {
    position: [252, 89.5, 36] as [number, number, number],
    rider: true,
    foot: false,
    grounded: true,
    yaw: 0.4,
    clock: 21,
    sunset: 12,
    broken: ['palace/-230/-300', 'house/-409/305', 'square/252/36'],
    waypoint: [867, 80, -693] as [number, number, number],
  }
  const save = restorePosition(player, realm, oldState)!
  assert.equal(player.perched?.site, 'ramana')
  assert.equal(player.pos.y, sites.ramana[2] + 24.5)
  assert.equal(player.perched?.broken, true)
  assert.equal(realm.collision.list.find(b => b.site === 'palace')?.broken, true)
  assert.equal(realm.collision.list.filter(b => b.kind === 'house' && b.broken).length, 1)
  assert.deepEqual(save.marker, new Vector3(sites.mardakan[0], sites.mardakan[2], sites.mardakan[1]))
  const next = checkpoint(player, 21, 12, save.marker)
  assert.equal(next.world, 2)
  assert.deepEqual(oldState.position, [252, 89.5, 36])
  const copy = setup()
  restorePosition(copy.player, copy.realm, next)
  assert.deepEqual(copy.player.pos, player.pos)
})
test('A player can return to complete a mission after accidentally sinking every warship', () => {
  const { combat, realm, journey } = setup()
  const ships = realm.life.actors.filter(a => a.kind === 'ship')
  for (const a of ships) a.dead = true
  combat.replenish('sea')
  assert.equal(ships.filter(a => !a.dead).length, 1)
  journey.reward('ship')
  for (const a of ships) a.dead = true
  combat.replenish('sea')
  assert.equal(ships.filter(a => !a.dead).length, 0)
})
