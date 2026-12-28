import assert from 'node:assert/strict'
import test from 'node:test'
import { Texture, Vector3 } from 'three/webgpu'
import { Caspian } from '../src/geography/caspian'
import { seaLevel, shelfMap, waveBands } from '../src/geography/waves'
import { HALF, Heightfield, RES, STEP, sites } from '../src/land'

const land = new Heightfield()

test('Even phase-aligned Caspian waves stay inside the ice wall', () => {
  const maxHeight = waveBands.reduce((sum, band) => sum + Math.abs(band.amplitude), 0)
  assert.equal(seaLevel, -0.05)
  assert.ok(seaLevel + maxHeight <= 0.16)
  assert.ok(seaLevel - maxHeight > -0.29)
  const height = (t: number) =>
    waveBands.reduce(
      (y, { amplitude, kx, kz, omega, phase }) =>
        y + amplitude * Math.sin(kx * sites.sea[0] + kz * sites.sea[1] - omega * t + phase),
      seaLevel,
    )
  const samples = Array.from({ length: 600 }, (_, i) => height(i / 30))
  assert.ok(Math.max(...samples) - Math.min(...samples) > 0.22)
})

test('The shelf isolates inland water, preserves both mineral tints and leaves the western seam intact', () => {
  const chart = shelfMap(land)
  const pixels = chart.image.data
  const sample = ([x, z]: readonly number[], channel: number) =>
    pixels[4 * (Math.round((z + HALF) / STEP) * (RES + 1) + Math.round((x + HALF) / STEP)) + channel]
  assert.equal(sample(sites.sea, 2), 255)
  for (const site of [sites.masazir, sites.boyukshor, sites.bridge]) {
    assert.ok(sample(site, 1) > 0)
    assert.equal(sample(site, 2), 0)
  }
  assert.equal(sample(sites.masazir, 3), 255)
  assert.ok(sample(sites.boyukshor, 3) > 100 && sample(sites.boyukshor, 3) < 200)
  for (let i = 0; i < land.data.length; i++) {
    if (land.data[i] >= seaLevel) assert.equal(pixels[4 * i + 2], 0)
  }
  assert.equal(sample([-HALF, 0], 0), 0)
  assert.equal(sample([HALF, 0], 2), 255)
})

test('The same water mesh reuses five upward-facing radial grids with coverage beyond the far plane', () => {
  const sea = new Caspian(land, new Texture())
  const { water } = sea
  const eye = new Vector3(1000, 7, 774)
  assert.ok(water.material.positionNode)
  assert.equal(water.position.y, seaLevel)
  let previous = 0
  const grids = []
  for (let quality = 0; quality <= 4; quality++) {
    sea.update(12, quality, eye)
    const grid = water.geometry
    grids.push(grid)
    const p = grid.getAttribute('position')
    assert.ok(p.count > previous && p.count < 40000)
    previous = p.count
    const index = grid.index!
    assert.ok(index.array instanceof Uint16Array)
    // Positive area excludes folded or missing-centre triangles. A closed
    // 22 km outer polygon covers the full 20 km disk with a safety margin.
    let area = 0
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2)
      const signed =
        (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) - (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))
      assert.ok(signed > 0)
      area += signed / 2
    }
    assert.ok(area > Math.PI * 21980 ** 2 && area <= Math.PI * 22001 ** 2)
  }
  sea.update(13, 2, eye)
  assert.equal(sea.waterTime.value, 13)
  assert.equal(sea.water, water)
  assert.equal(water.geometry, grids[2])
  sea.update(14, 4, eye.set(0, 6000, 0))
  assert.equal(water.geometry, grids[0])
})
