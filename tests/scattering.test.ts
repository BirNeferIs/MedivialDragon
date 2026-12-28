import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { Dragon } from '../src/dragon'
import { makeSkin } from '../src/dragon/materials'
import { ScatteringMaterial } from '../src/dragon/scattering'
import { Rivals } from '../src/race/rivals'

test('Wing transmittance fades at the wrist, fingers and rim independently of opacity and glow', () => {
  const { materials, select } = makeSkin()
  const { web, crystal } = materials
  for (const [name, material] of Object.entries(materials)) {
    assert.equal(material instanceof ScatteringMaterial, name === 'web' || name === 'crystal')
  }
  assert.ok(crystal.flatShading && !crystal.transparent && crystal.depthWrite)
  assert.ok(web.forceSinglePass && web.depthWrite && web.side === T.DoubleSide)
  const { data, width, height } = (web.emissiveMap as T.DataTexture).image
  assert.ok(data)
  const mean = (u: number, v: number, du: number, dv: number) => {
    let total = 0,
      n = 0
    for (let y = Math.floor(v * height); y < height * (v + dv); y++) {
      for (let x = Math.floor(u * width); x < width * (u + du); x++) {
        total += data[(y * width + x) * 4 + 3]
        n++
      }
    }
    return total / n
  }
  const centre = mean(0.25, 0.55, 0.5, 0.33)
  assert.ok(centre > 150)
  assert.ok(mean(0.3, 0, 0.4, 0.12) < centre / 4)
  assert.ok(mean(0, 0.35, 0.04, 0.6) < centre / 4)
  assert.ok(mean(0.3, 0.97, 0.4, 0.03) < centre / 3)
  const albedo = (web.map as T.DataTexture).image.data!
  let litVeins = 0
  for (let k = 0; k < data.length; k += 4) {
    assert.equal(albedo[k + 3], 255)
    if (data[k] > 130 && data[k + 3] < 32) litVeins++
  }
  assert.ok(litVeins > 100)
  const pipeline = web.customProgramCacheKey()
  const tint = web.emissive
  for (const ice of [true, false]) {
    select(ice)
    assert.equal(web.emissive, tint)
    assert.equal(tint.b > tint.r, ice)
    assert.ok(web.emissiveIntensity > 0)
    assert.equal(web.opacity, ice ? 0.88 : 0.96)
    assert.equal(web.customProgramCacheKey(), pipeline)
  }
})

test('A shared texture and a per-vertex mask isolate the three rival membranes in their existing draws', () => {
  const dragon = new Dragon()
  const player = dragon.root.getObjectByName('Drake web') as T.SkinnedMesh<T.BufferGeometry, ScatteringMaterial>
  const rivals = new Rivals(dragon)
  for (const mesh of rivals.root.children) {
    assert.ok(mesh instanceof T.SkinnedMesh && mesh.material instanceof ScatteringMaterial)
    assert.equal(mesh.material.emissiveMap, player.material.emissiveMap)
    assert.ok(mesh.material.forceSinglePass)
    const g = mesh.geometry
    assert.equal(g.groups.length, 0)
    const mask = g.getAttribute('membrane')
    assert.equal(mask.count, g.getAttribute('position').count)
    const index = g.getIndex()!
    let web = 0
    for (let i = 0; i < index.count; i += 3) {
      const bit = mask.getX(index.getX(i))
      assert.ok(bit === 0 || bit === 1)
      assert.equal(mask.getX(index.getX(i + 1)), bit)
      assert.equal(mask.getX(index.getX(i + 2)), bit)
      web += bit
    }
    assert.ok(web > 0 && web < index.count / 3)
  }
})
