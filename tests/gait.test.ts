import test from 'node:test'
import assert from 'node:assert/strict'
import { Gait, thighLength, shinLength } from '../src/dragon/gait'

test('Boots plant on the floor without sliding over all supported steps and directions', () => {
  for (const speed of [-10, -5, 0, 5, 10]) {
    const counts = []
    for (const hz of [30, 60, 144]) {
      const g = new Gait()
      const history = new Map<number, number>()
      let count = 0,
        last = 0,
        lift = 0
      for (let i = 0; i < hz * 6; i++) {
        g.advance(1 / hz, speed, i === 0)
        if (g.contact) {
          assert.notEqual(g.contact, last)
          last = g.contact
          count++
        }
        for (const s of [-1, 1]) {
          const a = g.leg(s)
          const h = g.hip - 0.115 - thighLength * Math.cos(a.thigh) - shinLength * Math.cos(a.thigh + a.knee)
          const z = -thighLength * Math.sin(a.thigh) - shinLength * Math.sin(a.thigh + a.knee)
          assert.ok(Math.abs(h - a.lift) < 0.002)
          assert.ok(Math.abs(z - a.z) < 0.001)
          assert.ok(h > -0.00001)
          assert.ok(a.knee <= 0 && a.knee > -2.22)
          lift = Math.max(lift, h)
          if (a.stance) {
            const worldZ = z - (speed * (i + 1)) / hz
            if (history.has(s)) assert.ok(Math.abs(worldZ - history.get(s)!) < 0.00001)
            history.set(s, worldZ)
          } else history.delete(s)
        }
      }
      assert.ok(speed === 0 ? lift < 0.0001 : lift > 0.234)
      counts.push(count)
    }
    assert.deepEqual(
      counts,
      [0, 1, 2].map(() => (speed === 0 ? 0 : Math.abs(speed) === 10 ? 28 : 21)),
    )
  }
})

test('Starting, reversing and stopping resolve smoothly to the two-foot standing pose', () => {
  const g = new Gait()
  for (const v of [5, -5, 10, 0]) {
    for (let i = 0; i < 72; i++) {
      const before = g.hip
      g.advance(1 / 60, v)
      assert.ok(Math.abs(g.hip - before) < 0.052)
      for (const side of [-1, 1]) {
        const a = g.leg(side)
        assert.ok(Number.isFinite(a.knee + a.thigh + a.ankle))
      }
    }
  }
  assert.equal(g.contact, 0)
  assert.ok(Math.abs(g.hip - 0.974) < 1e-5)
  assert.ok(Math.abs(g.leg(-1).z - g.leg(1).z) < 0.001)
})
