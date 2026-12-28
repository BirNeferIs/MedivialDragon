import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Atlas } from '../src/atlas'
test('Atlas zoom is anchored under the cursor across portrait and landscape', () => {
  for (const [w, h] of [
    [1080, 630],
    [620, 1100],
  ]) {
    const a = new Atlas()
    const t = () => [a.x + (w * 0.57 - w / 2) * a.metres(w, h), a.z + (h * 0.43 - h / 2) * a.metres(w, h)]
    const target = t()
    for (let i = 0; i < 9; i++) {
      a.zoomBy(1, w, h, w * 0.57, h * 0.43)
      assert.ok(Math.hypot(t()[0] - target[0], t()[1] - target[1]) < 1e-8)
    }
    assert.ok(a.max)
    for (let i = 0; i < 9; i++) a.press('Minus', w, h)
    assert.ok(a.min && !a.x && !a.z)
  }
})
test('Clicking, dragging and viewing the unannotated relief never conflict', () => {
  const a = new Atlas()
  a.begin(2, 230, 180)
  assert.ok(!a.release(1))
  a.drag(2, 232, 179, 880, 480)
  assert.ok(a.release(2))
  a.press('Equal', 880, 480)
  a.begin(1, 260, 180)
  a.drag(1, 160, 300, 880, 480)
  assert.ok(a.x > 0 && a.z < 0 && !a.release(1))
  a.press('KeyH', 880, 480)
  a.begin(3, 90, 90)
  assert.ok(!a.release(3))
  a.press('Digit0', 880, 480)
  assert.equal(a.zoom, 1)
  assert.ok(!a.x && !a.z && !a.labels)
})
