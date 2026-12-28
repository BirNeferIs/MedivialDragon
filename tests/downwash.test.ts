import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Vector3 } from 'three/webgpu'
import type { Flight } from '../src/flight'
import { Downwash } from '../src/effects/downwash'

function pass(
  height: number,
  speed: number,
  bank: number,
  y = 3,
  hz = 60,
  phase = Math.PI + 0.63,
  grounded = false,
) {
  const wash = new Downwash()
  const f = {
    pos: new Vector3(355, y + height, 17),
    yaw: 0,
    bank,
    speed,
    rise: 0,
    grounded,
    collision: { land: { ground: () => y, floor: () => Math.max(0, y) }, at: () => y },
  } as unknown as Flight
  let left = 0,
    right = 0
  const plume = {
    push: (
      x: number,
      _y: number,
      _z: number,
      width: number,
      _h: number,
      _angle: number,
      _r: number,
      _g: number,
      _b: number,
      a: number,
    ) => {
      if (width < 1) return
      if (x < f.pos.x) left += a / hz
      else right += a / hz
    },
  }
  for (let i = 0; i < hz; i++) wash.step(1 / hz, f, phase, 0.36, 1, 2, true, plume)
  const total = left + right
  wash.reset()
  wash.step(1 / hz, f, phase, 0.36, 1, 2, false, plume)
  assert.equal(left + right, total)
  return { left, right, total }
}
test('Only low free flight produces the two wind-swept sand trails', () => {
  const flat = pass(4, 86, 0)
  assert.ok(flat.left > 1 && flat.right > 1)
  assert.equal(pass(26, 90, 0).total, 0)
  assert.equal(pass(8, 86, 0, -4).total, 0)
  assert.equal(pass(2, 0, 0, 3, 60, 4, true).total, 0)
  const banked = pass(10, 83, 0.52)
  assert.ok(banked.left > banked.right * 2)
  const upstroke = pass(6, 3, 0, 3, 60, 0.63)
  assert.ok(upstroke.total < pass(6, 3, 0).total * 0.18)
})
test('Downwash density follows distance, not monitor refresh rate', () => {
  const a = pass(5, 69, 0.1, 3, 30)
  const b = pass(5, 69, 0.1, 3, 144)
  assert.ok(Math.abs(a.total / b.total - 1) < 0.08)
})
