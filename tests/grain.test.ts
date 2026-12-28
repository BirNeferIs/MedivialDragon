import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, InstancedMesh, Matrix4, Vector3 } from 'three/webgpu'
import { biome, duneCover, steppeCover } from '../src/geography/biome'
import { grainMap, grainUV } from '../src/geography/grain'
import { fields, HALF, Heightfield, roads, saltDistance, sites, STEP, villages } from '../src/land'
import { Terrain } from '../src/terrain'

test('Sand, grit, salt and water wrap continuously and leave foam centred on zero', () => {
  const { width: n, data } = grainMap().image
  for (let channel = 0; channel < 4; channel++) {
    let sum = 0,
      squares = 0,
      edge = 0,
      all = 0
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const k = (y * n + x) * 4 + channel,
          value = data[k]
        sum += value
        squares += value * value
        const dx = Math.abs(value - data[k + (x ? -4 : 4 * (n - 1))])
        const dy = Math.abs(value - data[k + (y ? -4 * n : 4 * n * (n - 1))])
        if (x === 0) edge += dx
        if (y === 0) edge += dy
        all += dx + dy
      }
    const mean = sum / (n * n)
    const deviation = Math.sqrt(squares / (n * n) - mean ** 2) / 255
    assert.ok(deviation > 0.025, 'empty texture channel ' + channel)
    assert.ok(edge * n < 1.4 * all, 'abrupt wrap on channel ' + channel)
    if (channel === 0) {
      assert.ok(Math.abs(mean / 255 - 0.829) < 0.002)
      assert.ok(deviation > 0.045 && deviation < 0.075)
    }
  }
})

test('Wind bends the texture continuously without folding any terrain triangles', () => {
  const row: number[] = [],
    previous: number[] = []
  let changes = 0
  for (let z = -HALF; z <= HALF; z += STEP) {
    row.length = 0
    for (let x = -HALF; x <= HALF; x += STEP) {
      const i = row.length
      grainUV(x, z, row)
      if (i === 0 || z === -HALF) continue
      const dx = row[i] - row[i - 2],
        dz = row[i + 1] - row[i - 1]
      const u = row[i] - previous[i],
        v = row[i + 1] - previous[i + 1]
      const tx = previous[i] - previous[i - 2],
        tz = previous[i + 1] - previous[i - 1]
      const a = row[i - 2] - previous[i - 2],
        b = row[i - 1] - previous[i - 1]
      assert.ok(dx * v - dz * u > 0 && tx * b - tz * a > 0)
      if (Math.abs(dz) > 0.01) changes++
    }
    previous.length = 0
    previous.push(...row)
  }
  assert.ok(changes > 50000)
})

test('Sand stays warm on slip faces, darkens near the water and excludes steppe grass at crests', () => {
  const sand = duneCover(355, 40, 47)
  assert.equal(sand, 1)
  assert.equal(steppeCover(355, 40, 47, 0.1, sand), 0)
  const face = biome(355, 40, 47, 0.62, new Color(), 0.52)
  const ramp = biome(355, 40, 47, 0.12, new Color(), -0.12)
  assert.ok(face.r > 1.8 * face.g && face.g > face.b && ramp.g > face.g)
  const wet = biome(1226, 480, 0.6, 0.1, new Color())
  const dry = biome(1226, 480, 4.2, 0.1, new Color())
  assert.ok(wet.g < dry.g * 0.65 && dry.r > dry.g && dry.g > dry.b)
})

test('Scenery has ground contact on all profiles and stays out of flight corridors and farms', () => {
  const land = new Heightfield(),
    terrain = new Terrain(land)
  const grass = terrain.root.getObjectByName('Çəmən topaları')
  assert.ok(grass instanceof InstancedMesh)
  const { rocks } = terrain
  const geometry = rocks.geometry
  const eye = new Vector3(0, 72, 0)
  for (let q = 0; q <= 4; q++) {
    terrain.update(1, q, eye)
    assert.equal(rocks.geometry, geometry)
    assert.ok(rocks.visible && rocks.parent?.visible)
    assert.equal(grass.visible, q > 0)
  }
  const matrix = new Matrix4(),
    p = new Vector3()
  const pos = geometry.attributes.position
  const zones = [
    [...sites.bridge, 200, 125],
    [sites.lair[0], sites.lair[1] + 58, 0, 40, 78],
    ...roads.map(site => [...site, 0, 300, 15]),
    ...villages.map(site => [...site, 80, 70]),
    ...fields.map(site => [...site, 75, 57]),
  ]
  for (const mesh of [rocks, grass]) {
    assert.ok(mesh.count > 500 && mesh.count < mesh.instanceMatrix.count)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      p.setFromMatrixPosition(matrix)
      const radius = mesh === rocks ? matrix.getMaxScaleOnAxis() * 1.24 : 0
      assert.ok(saltDistance(p.x, p.z) > 22 + radius)
      for (const [x, z, , w, d] of zones)
        assert.ok(Math.abs(p.x - x) > w + radius || Math.abs(p.z - z) > d + radius)
      if (mesh === grass) {
        assert.ok(Math.abs(p.y - land.ground(p.x, p.z)) < 0.001)
        continue
      }
      assert.ok(p.y < land.ground(p.x, p.z))
      let above = false,
        below = false
      for (let j = 0; j < pos.count && !(above && below); j++) {
        p.fromBufferAttribute(pos, j).applyMatrix4(matrix)
        if (p.y > land.ground(p.x, p.z)) above = true
        else below = true
      }
      assert.ok(above && below, 'buried or floating rock ' + i)
    }
  }
})
