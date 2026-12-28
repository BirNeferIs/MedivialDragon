import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Vector3 } from 'three/webgpu'
import { Collision, Flight } from '../src/flight'
import { Heightfield, fleet } from '../src/land'
import {
  altitudeLimit,
  CaspianRace,
  chronometer,
  gates,
  rivalPose,
  routeLength,
  start,
  width,
} from '../src/race/course'
import { RaceSession } from '../src/race/session'

const land = new Heightfield()
const collision = new Collision(land)

test('The Caspian race, all three lanes and 26 marker bases are on water, clear of patrols', () => {
  assert.ok(routeLength > 2600 && routeLength < 2650)
  const testSea = (p: Vector3) => {
    assert.ok(land.ground(p.x, p.z) < -0.75, p.toArray().join(','))
    for (const [x, z] of fleet) {
      const d = Math.hypot(p.x - x + 6.47, Math.max(0, Math.abs(p.z - z) - 126))
      assert.ok(d > 18, 'ship range ' + d)
    }
  }
  testSea(start)
  for (const { pos, side } of gates) {
    testSea(pos)
    for (const s of [-1, 1]) testSea(pos.clone().addScaledVector(side, s * width))
  }
  const race = new CaspianRace()
  for (const [i, r] of race.rivals.entries()) {
    for (let j = 0; j < 3600; j++) {
      rivalPose(r, j / 50, i)
      testSea(r.pos)
      if (r.distance === routeLength) break
    }
    assert.equal(r.distance, routeLength)
  }
})

test('Swept crossing rejects high and wide passes and does not skip the following gate', () => {
  const { pos, direction, side } = gates[0]
  for (const [dx, y, accepted] of [
    [0, 11, true],
    [52, 4, true],
    [54, 4, false],
    [1, altitudeLimit + 2, false],
  ] as const) {
    const race = new CaspianRace()
    race.begin()
    race.step(3, start)
    const p = pos.clone().addScaledVector(side, dx)
    p.y = y
    race.step(1, p.clone().addScaledVector(direction, -10))
    const event = race.step(0.06, p.clone().addScaledVector(direction, 10))
    assert.equal(event, accepted ? 'gate' : undefined)
    assert.equal(race.passed, accepted ? 1 : 0)
    if (!accepted) {
      race.step(0.5, pos.clone().addScaledVector(direction, -5))
      assert.equal(race.passed, 1)
    }
    race.step(0.1, pos)
    assert.equal(race.passed, 1)
  }
})

test('First and last place, hundredths and a previous record survive the finish line', () => {
  assert.equal(chronometer(65.897), '1:05.90')
  for (const [dt, place] of [
    [2, 1],
    [7, 4],
  ]) {
    const r = new CaspianRace()
    r.begin(43)
    r.step(3, start)
    for (const point of gates) r.step(dt, point.pos)
    assert.equal(r.place, place)
    assert.equal(r.finished, true)
    const time = r.time
    r.step(0.02, start)
    assert.equal(r.time, time)
    assert.equal(r.record, place === 1)
    assert.equal(r.best, Math.min(time, 43))
  }
})

test('Racing is reversible from a perched rider, and restores the campaign flight object', () => {
  const f = new Flight(collision)
  f.jumpTo('ramana')
  f.rider = true
  f.land()
  for (let j = 0; j < 240; j++) f.tick(1 / 60, new Set(), 0, 0)
  assert.ok(f.grounded && f.perched)
  f.energy = 57
  f.hp = 61
  const pos = f.pos.clone(),
    b = f.perched
  const r = new RaceSession()
  r.launch(f)
  assert.deepEqual(f.pos, start)
  assert.equal(f.perched, null)
  r.launch(f)
  r.leave(f)
  assert.equal(f.perched, b)
  assert.ok(f.grounded && f.rider)
  assert.deepEqual(f.pos, pos)
  assert.equal(f.hp, 61)
  assert.equal(f.energy, 57)
})

test('Both dragons finish using only steering and boost inputs across multiple refresh rates', () => {
  for (const hz of [30, 60, 144]) {
    for (const ice of [false, true]) {
      const f = new Flight(collision),
        r = new RaceSession()
      f.ice = ice
      r.launch(f)
      r.advance(3, f)
      let turnRate = 0
      for (let i = 0; i < 50 * hz && !r.finished; i++) {
        const { x, z } = r.gate.pos
        const yaw = Math.atan2(f.pos.x - x, f.pos.z - z) - f.yaw
        const error = Math.atan2(Math.sin(yaw), Math.cos(yaw)) - 0.15 * turnRate
        const keys = new Set(['ShiftLeft'])
        if (error > 0.024) keys.add('KeyA')
        if (error < -0.024) keys.add('KeyD')
        const before = f.yaw
        f.tick(1 / hz, keys, 0, 0)
        turnRate = ((f.yaw - before) * hz) / (1.65 - Math.abs(f.speed) * 0.005)
        r.advance(1 / hz, f)
        assert.equal(f.pos.y, start.y)
      }
      assert.ok(r.finished, 'gate ' + (r.passed + 1) + ' at ' + hz + ' Hz')
      assert.equal(r.place, 1)
    }
  }
})
