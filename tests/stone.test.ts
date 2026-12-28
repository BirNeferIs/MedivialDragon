import assert from 'node:assert/strict'
import test from 'node:test'
import { DataTexture, LinearMipmapLinearFilter, RepeatWrapping } from 'three/webgpu'
import { grainMap } from '../src/geography/grain'
import { grainSlopes, limestoneMap } from '../src/geography/microrelief'
import { limestone } from '../src/stone'

test('A ripple and a crust edge keep their height, sign and axis across both tile seams', () => {
  const n = 128
  const pixels = new Uint8Array(4 * n * n).fill(128)
  pixels[4 * (n - 1)] -= 28
  pixels[4 * n * (n - 1) + 2] += 44
  const slopes = grainSlopes(new DataTexture(pixels, n, n)).image.data
  assert.ok(slopes)
  const rise = (channel: number) => (slopes[channel] / 127.5 - 1) * (48 / n)
  assert.ok(Math.abs(rise(0) - 0.045) < 0.002)
  assert.ok(Math.abs(rise(1)) < 0.002)
  assert.ok(Math.abs(rise(2)) < 0.002)
  assert.ok(Math.abs(rise(3) + 0.035) < 0.002)
})

test('Wind ridges run across the shore, salt has no preferred axis, and sea noise is unchanged', () => {
  const grain = grainMap()
  assert.ok(grain.image.data)
  const before = grain.image.data.slice()
  const { data, width: n } = grainSlopes(grain).image
  assert.ok(data)
  assert.deepEqual(grain.image.data, before)
  const rms = [0, 1, 2, 3].map(channel => {
    let sum = 0,
      squares = 0
    for (let i = channel; i < data.length; i += 4) {
      const d = data[i] / 127.5 - 1
      sum += d
      squares += d * d
    }
    assert.ok(Math.abs(sum) / n ** 2 < 0.001)
    return Math.sqrt(squares) / n
  })
  assert.ok(rms[0] > 0.02 && rms[1] > 2 * rms[0])
  assert.ok(rms[2] > 0.05 && Math.abs(rms[2] - rms[3]) < 0.01)
})

test('Limestone weathering is continuous at wrap, with darker recesses and no clipped slopes', () => {
  const map = limestoneMap()
  assert.equal(map, limestoneMap())
  assert.equal(map.wrapS, RepeatWrapping)
  assert.equal(map.wrapT, RepeatWrapping)
  assert.equal(map.minFilter, LinearMipmapLinearFilter)
  assert.equal(map.generateMipmaps, true)
  const { data, width: n } = map.image
  assert.ok(data)
  let pale = 0,
    deep = 0,
    surface = 0,
    pits = 0
  for (let channel = 0; channel < 4; channel++) {
    let edges = 0,
      total = 0
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const k = (y * n + x) * 4 + channel
        const v = data[k]
        if (channel === 0) {
          if (data[k + 3] > 190) {
            pits++
            deep += v
          } else if (data[k + 3] < 12) {
            surface++
            pale += v
          }
        } else if (channel < 3) assert.ok(v > 0 && v < 255)
        const dx = Math.abs(v - data[k + (x ? -4 : 4 * (n - 1))])
        const dy = Math.abs(v - data[k + (y ? -4 * n : 4 * n * (n - 1))])
        if (x === 0) edges += dx
        if (y === 0) edges += dy
        total += dx + dy
      }
    }
    assert.ok(edges * n < 1.5 * total)
  }
  assert.ok(pits > n * n * 0.025 && pale / surface > deep / pits + 45)
})

test('Both instanced rock and vertex-tinted land use mapped normals, roughness and cavities', () => {
  const rock = limestone(),
    terrain = limestone(grainMap())
  assert.equal(rock.vertexColors, false)
  assert.equal(terrain.vertexColors, true)
  for (const material of [rock, terrain]) {
    assert.ok(material.normalNode)
    assert.ok(material.roughnessNode)
    assert.ok(material.aoNode)
  }
})
