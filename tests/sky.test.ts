import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { dayAt } from '../src/flight'
import { Heightfield, spawn } from '../src/land'
import { Atmosphere } from '../src/sky'
import { skyField, skyPanorama, solarArc } from '../src/sky-panorama'

test('Sky probe keeps linear HDR radiance, a blue dome and one sunward lobe', () => {
  const map = skyPanorama(skyField())
  assert.equal(map.mapping, T.EquirectangularReflectionMapping)
  assert.equal(map.type, T.HalfFloatType)
  assert.equal(map.colorSpace, T.LinearSRGBColorSpace)
  assert.equal(map.wrapS, T.RepeatWrapping)
  const { data, width, height } = map.image
  assert.ok(data)
  assert.equal(width, 2 * height)
  const pixel = (u: number, v: number, channel: number) =>
    T.DataUtils.fromHalfFloat(data[4 * (Math.floor(v * height) * width + Math.floor(u * width)) + channel])
  const warm = pixel(0.25, 0.56, 0)
  assert.ok(warm > 1 && warm > 2 * pixel(0.75, 0.56, 0))
  assert.ok(pixel(0.4, 0.97, 2) > pixel(0.4, 0.97, 0))
  for (let i = 0; i < data.length; i++) {
    const value = T.DataUtils.fromHalfFloat(data[i])
    assert.ok(value >= 0 && value < 4)
  }
})

test('The shadow key and prefiltered environment stay aligned across the day and night', () => {
  const scene = new T.Scene()
  const land = new Heightfield()
  const sky = new Atmosphere(scene, land)
  const camera = new T.PerspectiveCamera()
  const eye = camera.position.set(spawn.x, 72, spawn.z)
  const key = scene.children.find(o => o instanceof T.DirectionalLight)
  assert.ok(key instanceof T.DirectionalLight && key.castShadow)
  const probe = scene.environmentNode
  assert.ok(probe)
  const direction = new T.Vector3()
  for (let t = 0; t <= 330; t++) {
    sky.update(t, dayAt(t), camera, eye, 0, 0, 2, t)
    const { azimuth, elevation } = solarArc(t)
    direction.subVectors(key.position, key.target.position).normalize()
    assert.ok(Math.abs(direction.y - Math.sin(elevation)) < 1e-6)
    assert.ok(Math.abs(Math.atan2(direction.x, -direction.z) - azimuth) < 1e-6)
    assert.ok(Math.abs(scene.environmentRotation.y + azimuth) < 1e-6)
    assert.equal(scene.environmentNode, probe)
    assert.ok(key.intensity > 0 && Number.isFinite(key.intensity))
    if (t === 0) assert.ok(key.color.r > key.color.b)
    if (t === 165) assert.ok(key.color.b > key.color.r)
  }
  assert.ok(solarArc(46).elevation > solarArc(0).elevation)

  sky.update(46, 1, camera, eye, 1, 0, 2, 46)
  const dust = scene.getObjectByName('Xəzri · qum')
  assert.ok(dust instanceof T.Mesh && dust.visible)
  const { index, drawRange } = dust.geometry
  assert.ok(drawRange.count > 0)
  const points = dust.geometry.getAttribute('position')
  for (let i = 0; i < drawRange.count; i++) {
    const n = index.getX(i)
    assert.ok(points.getY(n) >= land.floor(points.getX(n), points.getZ(n)))
  }
  sky.update(80, 1, camera, eye, 0, 0, 2, 80)
  assert.equal(dust.visible, false)
})
