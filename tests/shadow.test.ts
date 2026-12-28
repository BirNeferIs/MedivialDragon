import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { Heightfield } from '../src/land'
import { SunShadow } from '../src/shadow'

const land = new Heightfield()
const sun = new T.Vector3(-0.2, 0.5, -0.84).normalize()
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} ≠ ${b}`)

function rig() {
  const key = new T.DirectionalLight()
  const shadows = new SunShadow(key, land)
  const cam = new T.PerspectiveCamera()
  const pos = new T.Vector3(-150, 40, -7)
  cam.position.copy(pos).add(new T.Vector3(1, 10, 26))
  const { shadow } = key
  const node = shadow.shadowNode
  assert.ok(node && 'renderShadow' in node && typeof node.renderShadow === 'function')
  const renderShadow = node.renderShadow.bind(node)
  const map = (shadow.map = new T.RenderTarget(shadow.mapSize.width, shadow.mapSize.height))
  const frame = new T.NodeFrame()
  frame.scene = new T.Scene()
  frame.scene.add(key, key.target)
  frame.renderer = {
    render(scene: T.Scene, camera: T.Camera) {
      assert.equal(scene, frame.scene)
      assert.equal(camera, shadow.camera)
    },
  } as T.WebGPURenderer
  const draw = (quality: number, light = 1, storm = 0, direction = sun) => {
    shadows.update(direction, pos, cam, quality, light, storm)
    frame.scene!.updateMatrixWorld()
    if (shadow.autoUpdate) renderShadow(frame)
    return map.viewport.width
  }
  return { key, shadow, pos, cam, map, draw }
}

test('Sunlight gains resolution and reach without invalidating hidden receivers on profile changes', () => {
  const { shadow, map, draw } = rig()
  const filter = shadow.filterNode
  assert.ok(filter)
  let resolution = 0,
    reach = 0,
    texel = Infinity
  for (const q of [1, 2, 3, 4]) {
    const size = draw(q)
    const { camera } = shadow
    assert.ok(size > resolution && size <= map.width)
    assert.ok(camera.right > reach && (camera.right * 2) / size < texel)
    assert.ok(shadow.normalBias > 0 && shadow.normalBias < (camera.top * 2) / size)
    assert.ok(-shadow.bias * (camera.far - camera.near) < (camera.right * 2) / size)
    close(map.viewport.x * 2 + size, map.width)
    close(map.viewport.y * 2 + size, map.height)
    resolution = size
    reach = camera.right
    texel = (reach * 2) / size
  }
  for (const q of [0, 2, 1, 4, 3, 0, 1]) {
    draw(q)
    assert.equal(shadow.filterNode, filter)
    assert.equal(shadow.map, map)
    assert.equal(shadow.autoUpdate, q !== 0)
    assert.equal(shadow.intensity === 0, q === 0)
  }
})

test('Moving the chase rig translates the shadow of a static landmark by whole texels on either backend', () => {
  const { key, pos, cam, shadow, draw } = rig()
  const landmark = new T.Vector3(-152, 37, -12)
  for (const backend of [T.WebGPUCoordinateSystem, T.WebGLCoordinateSystem]) {
    shadow.camera.coordinateSystem = backend
    for (const q of [1, 2, 3, 4]) {
      const size = draw(q)
      const start = landmark.clone().applyMatrix4(shadow.matrix)
      for (let i = 0; i < 24; i++) {
        const step = new T.Vector3(0.041, 0.073, -0.45)
        pos.add(step)
        cam.position.add(step)
        draw(q)
        const diff = landmark.clone().applyMatrix4(shadow.matrix).sub(start).multiplyScalar(size)
        close(diff.x, Math.round(diff.x))
        close(diff.y, Math.round(diff.y))
        close(key.position.clone().sub(key.target.position).normalize().dot(sun), 1)
      }
    }
  }
})

test('The dragon stays inside the shadow map from landing to the flight ceiling', () => {
  const { pos, cam, shadow, draw } = rig()
  for (const q of [1, 2, 3, 4]) {
    for (const height of [40, 65, 300, 2540]) {
      pos.y = height
      cam.position.copy(pos).add(new T.Vector3(0, 13, 28))
      draw(q)
      assert.ok(shadow.autoUpdate)
      for (const offset of [new T.Vector3(14, 7, 0), new T.Vector3(-14, -7, 0), new T.Vector3(0, -3, 15)]) {
        const uv = offset.add(pos).applyMatrix4(shadow.matrix)
        assert.ok(uv.subScalar(0.5).length() < 0.3)
      }
    }
  }
})

test('The solar arc rotates the texel grid around the local subject even near the map edge', () => {
  const { key, pos, cam, shadow, draw } = rig()
  pos.set(1820, 20, -1720)
  cam.position.copy(pos).add(new T.Vector3(1, 10, 26))
  const axis = new T.Vector3(0, 1, 0)
  for (let i = 0; i < 18; i++) {
    const size = draw(2, 1, 0, sun.clone().applyAxisAngle(axis, i * 0.00014))
    const anchor = key.target.position.clone()
    const uv = anchor.clone().applyMatrix4(shadow.matrix)
    draw(2, 1, 0, sun.clone().applyAxisAngle(axis, (i + 1) * 0.00014))
    const diff = anchor.applyMatrix4(shadow.matrix).sub(uv).multiplyScalar(size)
    assert.ok(Math.abs(diff.x) < 0.001 && Math.abs(diff.y) < 0.001)
  }
})

test('Moonlight and dust soften the shadow, the atlas suspends it and the free camera restores it', () => {
  const { key, shadow, cam, draw } = rig()
  draw(2)
  const day = shadow.intensity
  draw(2, 1, 1)
  const storm = shadow.intensity
  draw(2, 0)
  assert.ok(shadow.intensity > 0 && shadow.intensity < storm && storm < day && day <= 1)
  cam.position.set(0, 6000, 0)
  cam.lookAt(0, 0, 0)
  shadow.needsUpdate = true
  draw(2)
  assert.equal(shadow.autoUpdate || shadow.needsUpdate, false)
  assert.equal(shadow.intensity, 0)
  cam.position.set(1250, 35, -420)
  cam.lookAt(1250, 15, -460)
  draw(2)
  assert.equal(shadow.autoUpdate, true)
  close(shadow.intensity, day)
  assert.ok(key.target.position.distanceTo(cam.position) < 65)
})
