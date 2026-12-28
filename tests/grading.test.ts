import assert from 'node:assert/strict'
import test from 'node:test'
import { LinearFilter } from 'three/webgpu'
import { gainUnit, gradeSize as n, gradeTextures } from '../src/grading'

const textures = gradeTextures()

function gains(x: number, y = x, z = x) {
  const i = 4 * (x + n * (y + n * z))
  const texels = textures.map(t => Array.from(t.image.data!.slice(i, i + 4), v => v / gainUnit))
  return [texels.map(v => v[3]), ...texels.map(v => v.slice(0, 3))]
}

test('Four looks share three trilinear textures and split warm light from cool shade', () => {
  assert.equal(textures.length, 3)
  for (const lut of textures) {
    assert.equal(lut.minFilter, LinearFilter)
    assert.equal(lut.magFilter, LinearFilter)
    assert.equal(lut.image.data!.length, 4 * n ** 3)
    assert.ok(lut.image.data!.every(v => v > 0 && v < 255))
  }
  const [day, sunset, night, frost] = gains(6)
  assert.ok(Math.max(...day) - Math.min(...day) < 0.06)
  assert.ok(sunset[0] > sunset[1] && sunset[1] > sunset[2] && sunset[2] < day[2])
  assert.ok(gains(2)[1][2] > gains(2)[1][0])
  assert.ok(night[2] > night[1] && night[1] > night[0])
  assert.ok(frost[2] > frost[1] && frost[1] > night[1])
  assert.ok(gains(1)[2].every(v => v > 1))
})

test('Neutral ramps retain detail between texel centres from black soot to bright reflections', () => {
  let previous = Array(12).fill(0)
  for (let i = 0; i < n - 1; i++) {
    const corners = Array.from({ length: 8 }, (_, j) =>
      gains(i + (j & 1), i + ((j >> 1) & 1), i + (j >> 2)).flat(),
    )
    for (let step = 1; step <= 32; step++) {
      const f = step / 32
      const value = 4 * ((i + f) / (n - 1)) ** 2
      const current = Array(12).fill(0)
      corners.forEach((channels, j) => {
        const weight = (j & 1 ? f : 1 - f) * (j & 2 ? f : 1 - f) * (j & 4 ? f : 1 - f)
        channels.forEach((v, c) => (current[c] += v * weight * value))
      })
      assert.ok(current.every((v, c) => v > previous[c]))
      previous = current
    }
  }
  assert.ok(previous.every(v => v === 4))
})

test('Saturated foliage keeps its pigments and fire and ice have independent highlight shoulders', () => {
  for (const leaf of gains(2, 6, 1)) assert.ok(leaf.every(v => Math.abs(v - 1) < 0.03))
  for (const ember of gains(16, 0, 0)) assert.ok(ember[0] > 0.3 && ember[0] < 0.35)
  for (const flame of gains(16, 8, 3)) assert.ok(flame[0] > 0.6 && flame[0] < 0.75)
  for (const spark of gains(0, 0, 16)) assert.ok(spark[2] > 0.65 && spark[2] < 0.76)
  for (const ice of gains(3, 10, 16)) assert.equal(ice[2], 1)
})
