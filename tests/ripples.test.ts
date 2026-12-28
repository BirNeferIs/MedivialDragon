import assert from 'node:assert/strict'
import test from 'node:test'
import { LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu'
import { rippleMap } from '../src/geography/ripples'

test('Short waves carry the height derivatives across both wrapped seams', () => {
  const map = rippleMap()
  assert.equal(map.wrapS, RepeatWrapping)
  assert.equal(map.wrapT, RepeatWrapping)
  assert.equal(map.generateMipmaps, true)
  assert.equal(map.minFilter, LinearMipmapLinearFilter)
  const { data, width: n } = map.image
  const sample = (x: number, z: number, c: number) =>
    data[4 * (((z + n) % n) * n + ((x + n) % n)) + c] / 127.5 - 1
  let energyError = 0
  for (const axis of [0, 1]) {
    const dx = 1 - axis
    let correlation = 0,
      gradientPower = 0,
      normalPower = 0,
      bias = 0
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const gradient = sample(x + dx, z + axis, 2) - sample(x - dx, z - axis, 2)
        const normal = sample(x, z, axis)
        bias += normal
        correlation += normal * gradient
        gradientPower += gradient ** 2
        normalPower += normal ** 2
        if (axis === 0) {
          const squared = normal ** 2 + sample(x, z, 1) ** 2
          energyError += ((sample(x, z, 3) + 1) / 2 - squared) ** 2
        }
      }
    assert.ok(Math.abs(bias) / n ** 2 < 0.001)
    assert.ok(correlation / Math.sqrt(gradientPower * normalPower) > 0.98)
  }
  // Mips average the alpha channel separately. It must retain the amount
  // of wave energy lost when opposing normals cancel into a flat average.
  assert.ok(Math.sqrt(energyError) / n < 0.003)
})
