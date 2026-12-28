import assert from 'node:assert/strict'
import test from 'node:test'
import { masonryMaterial, trims, type Trim } from '../src/architecture/atlas'
import { GOLD, IRON, Mason, PALE, WALNUT, type Finish } from '../src/architecture/geometry'
import { packFinish } from '../src/architecture/patina'

function swatch(name: Trim, light: number) {
  const data = new Uint8ClampedArray([light, light, light, 255])
  packFinish(data, 1, name, 0, 0, 1, 1)
  return { rough: data[1] / 255, metal: data[2] / 255 }
}

test('Pitch, polished metal, oak and limestone retain distinct reflection widths', () => {
  const gold = swatch('gold', 243)
  const iron = swatch('iron', 217)
  const pitch = swatch('pitch', 172)
  const oak = swatch('oak', 138)
  const stone = swatch('ashlar', 207)
  assert.ok(gold.rough < iron.rough && iron.rough < pitch.rough)
  assert.ok(pitch.rough < oak.rough && oak.rough < stone.rough)
  assert.ok(gold.metal > iron.metal && iron.metal > 0.6)
  assert.equal(pitch.metal + oak.metal + stone.metal, 0)
  assert.ok(swatch('pitch', 198).rough > swatch('pitch', 140).rough + 0.3)
  assert.ok(swatch('ashlar', 120).rough > stone.rough)
  assert.ok(swatch('girih', 228).metal > 0.65 && swatch('girih', 24).metal === 0)
})

test('Tangent slopes follow canvas Y and stop at the edge of a trim', () => {
  const pixels = new Uint8ClampedArray(5 * 5 * 4).fill(246)
  const i = (x: number, y: number) => 4 * (x + y * 5)
  for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) pixels[i(x, y)] = 120
  pixels[i(2, 2)] = 219
  packFinish(pixels, 5, 'ashlar', 1, 1, 3, 3)
  assert.equal(pixels[i(0, 1)], 246)
  assert.equal(pixels[i(1, 1)], 128)
  assert.equal(pixels[i(1, 1) + 3], 128)
  assert.ok(pixels[i(1, 2)] < 80 && pixels[i(3, 2)] > 175)
  assert.ok(pixels[i(2, 1) + 3] > 175 && pixels[i(2, 3) + 3] < 80)
})

test('The packed trims cover one sheet and preserve the three combustion regions', () => {
  assert.deepEqual(trims.ashlar.slice(0, 4), [0, 0, 3072, 3072])
  assert.deepEqual(trims.oak.slice(0, 4), [3072, 0, 1024, 1024])
  assert.deepEqual(trims.stripe.slice(0, 4), [1024, 3072, 1024, 1024])
  const rects = Object.values(trims)
  let area = 0
  for (const [index, [x, y, w, h]] of rects.entries()) {
    assert.ok(x >= 0 && y >= 0 && x + w <= 4096 && y + h <= 4096)
    assert.ok([x, y, w, h].every(n => n % 4 === 0))
    area += w * h
    for (const [u, v, a, b] of rects.slice(0, index)) {
      assert.ok(x + w <= u || u + a <= x || y + h <= v || v + b <= y)
    }
  }
  assert.equal(area, 4096 ** 2)
})

test('Original roof and metal recipes share a single indexed draw at every distance without a DOM', () => {
  const sample: [Finish, Trim][] = [
    [['smooth', 0x5d5145], 'pitch'],
    [GOLD, 'gold'],
    [IRON, 'iron'],
    [PALE, 'smooth'],
    [WALNUT, 'oak'],
    [['ashlar', GOLD], 'ashlar'],
  ]
  for (const lod of [0, 1, 2] as const) {
    const m = new Mason(lod)
    for (const [finish] of sample) m.face([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], finish)
    const { material, geometry } = m.mesh('swatches')
    assert.equal(material, masonryMaterial(lod === 0))
    assert.equal(material.map, null)
    assert.equal(geometry.groups.length, 0)
    assert.equal(geometry.getIndex()!.count, 6 * sample.length)
    const uv = geometry.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) {
      const [x, y, w, h] = trims[sample[Math.floor(i / 4)][1]]
      const u = uv.getX(i) * 4096
      const v = (1 - uv.getY(i)) * 4096
      assert.ok(u > x && u < x + w && v > y && v < y + h)
    }
  }
})
