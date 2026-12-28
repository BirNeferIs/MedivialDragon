import test from 'node:test'
import assert from 'node:assert/strict'
import {
  coastline,
  geographicPosition,
  Heightfield,
  sites,
  volcanoes,
  saltDistance,
  saltLakes,
  reliefHeight,
  HALF,
  STEP,
} from '../src/land'
const land = new Heightfield()

test('The Absheron shelf connects west, encloses Baku Bay, and separates Pirallahi from the mainland', () => {
  assert.ok(land.ground(-HALF, 0) > 0)
  assert.ok(land.ground(-HALF, 500) > 0)
  assert.ok(land.ground(-HALF, -550) > 0)
  assert.ok(land.ground(-350, 472) < 0)
  assert.ok(land.ground(-350, 210) > 0)
  assert.ok(land.ground(-650, 464) > 0)
  for (const [lon, lat, dry] of [
    [50.36, 40.453, true],
    [50.298, 40.462, false],
    [50.18, 40.465, true],
    [49.792, 40.543, true],
    [49.783, 40.605, false],
    [50.116, 40.306, false],
  ] as const) {
    const { x, z } = geographicPosition(lon, lat)
    assert.equal(coastline(x, z) > 0, dry, lon + ' / ' + lat)
    assert.equal(land.ground(x, z) > 0, dry, lon + ' / ' + lat)
  }
  assert.ok(reliefHeight(-1410, 0) > reliefHeight(950, 0))
  assert.ok(sites.palace[2] > sites.baki[2] && sites.baki[2] > sites.maiden[2])
  assert.ok(coastline(sites.maiden[0], sites.maiden[1]) < 52)
})

test('Shah Dili is a continuous shallow sand spit surrounded by deep water beyond the shelf', () => {
  let last = 0
  for (let z = 610; z <= 1070; z += STEP) {
    const coast: number[] = []
    for (let x = 1530; x < 1900; x += STEP) {
      if (land.ground(x, z) > 0) coast.push(x)
    }
    assert.ok(coast.length > 1 && coast.length < 20, 'spit width at ' + z)
    assert.ok(!last || coast[0] <= last, 'broken strip at ' + z)
    last = coast[coast.length - 1]
  }
  assert.ok(land.ground(sites.shah[0], sites.shah[1]) > 0)
  assert.ok(land.ground(1800, 1300) < -35)
  assert.ok(land.ground(1930, 1510) < -35)
})

test('Two inland brine basins have solid rims and volcanic vents are not buried', () => {
  for (const [x, z] of saltLakes) {
    assert.ok(saltDistance(x, z) < -45)
    assert.ok(land.ground(x, z) < -5)
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12
      let rim = false
      for (let r = 0; r < 195; r += 2) {
        const u = x + r * Math.cos(a),
          v = z + r * Math.sin(a)
        if (saltDistance(u, v) > 2 && land.ground(u, v) > 0) rim = true
      }
      assert.ok(rim)
    }
  }
  for (const [x, z, y, , basin] of volcanoes) {
    assert.ok(Math.abs(land.ground(x, z) - y) < 0.1)
    let raised = 0
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        r = basin + 7
      if (land.ground(x + r * Math.cos(a), z + r * Math.sin(a)) > y + 1.1) raised++
    }
    assert.ok(raised > 11, String([x, z, raised]))
  }
})
