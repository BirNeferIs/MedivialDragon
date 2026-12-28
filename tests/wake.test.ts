import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { Collision, Flight } from '../src/flight'
import { Wakes } from '../src/geography/wake'
import { seaLevel } from '../src/geography/waves'
import { Heightfield, sites } from '../src/land'
import type { Actor } from '../src/life'
import { CaspianRace, start } from '../src/race/course'

const land = new Heightfield()

function scene() {
  const flight = new Flight(new Collision(land))
  flight.pos.copy(start)
  flight.yaw = Math.PI / 2
  const race = new CaspianRace()
  const wakes = new Wakes(land)
  const actors: Actor[] = []
  const mesh = wakes.root.children[0] as T.Mesh
  const spray = wakes.root.children[1] as T.Sprite
  const geometry = mesh.geometry
  const { position, color } = geometry.attributes
  let time = 0
  function tick(dt: number, quality = 2, eye = flight.pos) {
    time += dt
    race.step(dt, flight.pos)
    wakes.update(dt, time, flight, actors, race, quality, eye)
  }
  const vertices = () => [...new Set(geometry.index!.array.slice(0, geometry.drawRange.count))]
  const peak = () => Math.max(0, ...vertices().map(i => color.getW(i)))
  return { flight, race, wakes, actors, mesh, spray, position, geometry, vertices, tick, peak }
}

function skim(height: number, speed: number, quality = 2, fps = 60) {
  const world = scene()
  const { flight, tick } = world
  flight.pos.y = height
  flight.speed = speed
  tick(0, quality)
  for (let i = 0; i < fps; i++) {
    flight.pos.x -= speed / fps
    tick(1 / fps, quality)
  }
  return world
}

test('Both tracks remain in the water, respond to speed and altitude, and disperse after a climb', () => {
  const low = skim(3, 72)
  const raceHeight = skim(11, 72)
  const slow = skim(3, 15)
  assert.ok(low.peak() > raceHeight.peak() && raceHeight.peak() > slow.peak() && slow.peak() > 0)
  assert.ok(low.spray.count > raceHeight.spray.count && raceHeight.spray.count > 0)
  assert.equal(skim(21, 90).wakes.root.visible, false)
  assert.equal(skim(3, 0).wakes.root.visible, false)
  const { flight, tick, geometry, position, vertices } = low
  assert.equal(low.wakes.root.children.length, 2)
  assert.ok(geometry.drawRange.count > 0)
  const active = vertices()
  const offsets = active.map(i => position.getZ(i) - start.z)
  assert.ok(offsets.some(z => z > 6) && offsets.some(z => z < -6))
  for (const i of active) {
    assert.ok(Math.abs(position.getY(i) - seaLevel) < 0.34)
    assert.ok(position.getX(i) >= flight.pos.x - 6 && position.getX(i) <= start.x)
  }
  // Old foam stays behind as the dragon climbs and changes course.
  flight.pos.y = 28
  flight.yaw = 0
  const move = () => {
    flight.pos.z -= 1.2
    tick(1 / 60)
  }
  for (let i = 0; i < 48; i++) move()
  assert.ok(low.peak() > 0 && low.peak() < 0.6)
  assert.ok(vertices().every(i => position.getZ(i) > flight.pos.z + 20))
  for (let i = 0; i < 60; i++) move()
  assert.equal(low.wakes.root.visible, false)
})

test('Each racing opponent leaves an independent wake once the countdown ends', () => {
  const { race, flight, tick, vertices, position, mesh, spray } = scene()
  race.begin()
  for (let i = 0; i < 90; i++) tick(1 / 30)
  assert.ok(!mesh.visible && !spray.visible)
  for (let i = 0; i < 45; i++) tick(1 / 30)
  assert.ok(mesh.visible && spray.visible)
  for (const { pos } of race.rivals) {
    assert.ok(vertices().some(i => Math.hypot(position.getX(i) - pos.x, position.getZ(i) - pos.z) < 6))
  }
  race.end()
  flight.pos.set(-900, 22, 140)
  tick(1 / 30)
  assert.ok(!mesh.visible && !spray.visible)
})

test('A photo camera can move away and back without ageing the wake or respawning droplets', () => {
  const { flight, geometry, position, spray, tick, vertices, peak } = skim(4, 70)
  const count = geometry.drawRange.count
  const original = vertices().map(i => position.getY(i))
  const drops = spray.count
  tick(0, 2, new T.Vector3(0, 2000, 0))
  assert.equal(geometry.drawRange.count, 0)
  assert.equal(spray.count, 0)
  tick(0)
  assert.equal(geometry.drawRange.count, count)
  assert.equal(spray.count, drops)
  assert.deepEqual(
    vertices().map(i => position.getY(i)),
    original,
  )
  flight.collision.iceAt = () => true
  tick(0)
  assert.equal(peak(), 0)
  assert.equal(spray.count, 0)
})

test('Ship wakes launch from the +Z bow, fan past the stern, and stop emitting on ice or destruction', () => {
  const { tick, actors, position, vertices, geometry, mesh, spray } = scene()
  const root = new T.Group()
  root.position.set(sites.sea[0], 0, sites.sea[1])
  const ship: Actor = {
    kind: 'ship',
    root,
    radius: 14,
    height: 22,
    hp: 100,
    maxHp: 100,
    burning: false,
    frozen: false,
    dead: false,
  }
  actors.push(ship)
  const eye = root.position.clone().add(new T.Vector3(10, 7, 20))
  tick(0, 2, eye)
  for (let i = 0; i < 300; i++) {
    root.position.z += 4.8 / 30
    tick(1 / 30, 2, eye)
  }
  assert.ok(mesh.visible && spray.visible)
  const v = vertices()
  assert.ok(v.some(i => position.getZ(i) > root.position.z + 13))
  assert.ok(
    v.some(i => position.getZ(i) < root.position.z - 17 && Math.abs(position.getX(i) - root.position.x) > 6),
  )
  assert.ok(geometry.drawRange.count < 1600)
  ship.frozen = true
  for (let i = 0; i < 60; i++) tick(1 / 30, 2, eye)
  assert.ok(!mesh.visible && !spray.visible)
  ship.frozen = false
  ship.dead = true
  for (let i = 0; i < 60; i++) {
    root.position.z += 4.8 / 30
    tick(1 / 30, 2, eye)
  }
  assert.ok(!mesh.visible && !spray.visible)
})

test('Salt basins, the inland bridge, dry land, ice and teleports produce no spurious tracks', () => {
  for (const site of ['masazir', 'boyukshor', 'bridge', 'ramana', 'sea'] as const) {
    const { flight, wakes, tick } = scene()
    flight.collision.iceAt = () => site === 'sea'
    flight.pos.set(sites[site][0] + 8, 3, sites[site][1])
    flight.speed = 48
    tick(0)
    for (let i = 0; i < 24; i++) {
      flight.pos.x -= 0.8
      tick(1 / 60)
    }
    assert.equal(wakes.root.visible, false, site)
  }
  const { flight, wakes, tick } = skim(4, 52)
  flight.pos.set(sites.sea[0], 4, sites.sea[1])
  tick(1 / 60)
  assert.equal(wakes.root.visible, false)
})

test('All five profiles use the same path at 30, 60 and 120 Hz, with a bounded spray pool', () => {
  const reference = skim(3, 72, 2, 60)
  const counts: number[] = []
  for (let q = 0; q < 5; q++) {
    const { geometry, position, vertices, spray, tick, wakes } = skim(3, 72, q, q % 2 ? 120 : 30)
    assert.equal(geometry.drawRange.count, reference.geometry.drawRange.count)
    for (const i of vertices()) {
      assert.ok(Math.abs(position.getX(i) - reference.position.getX(i)) < 0.001)
      assert.ok(Math.abs(position.getZ(i) - reference.position.getZ(i)) < 0.001)
    }
    assert.ok(spray.count > 0 && spray.count <= 640)
    counts.push(spray.count)
    tick(0, q, new T.Vector3(0, 2000, 0))
    assert.equal(wakes.root.visible, false)
  }
  assert.ok(counts[4] > counts[0])
})
