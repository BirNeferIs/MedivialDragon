import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { Patches } from '../src/effects/patches'
import { MirrorCamera, PlanarReflection } from '../src/geography/planar'
import { seaLevel } from '../src/geography/waves'
import { Heightfield, sites } from '../src/land'

const land = new Heightfield()
const eye = () => {
  const camera = new T.PerspectiveCamera(57, 1.67, 0.28, 20000)
  camera.position.set(1106, 4, 744)
  camera.lookAt(1070, 3, 710)
  camera.rotateZ(0.18)
  camera.updateMatrixWorld()
  return camera
}

test('A banked mirror camera preserves waterline projections and clips submerged hulls on both backends', () => {
  const mirror = new MirrorCamera()
  const source = eye()
  const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-8, `${a} ≠ ${b}`)
  for (const system of [T.WebGPUCoordinateSystem, T.WebGLCoordinateSystem]) {
    source.coordinateSystem = system
    source.updateProjectionMatrix()
    assert.equal(mirror.reflect(source, system), true)
    close(mirror.position.y + source.position.y, 2 * seaLevel)
    const near = system === T.WebGLCoordinateSystem ? -1 : 0
    for (const [x, z] of [
      [1070, 710],
      [1076, 705],
      [1060, 720],
    ]) {
      const p = new T.Vector3(x, seaLevel, z)
      const actual = p.clone().project(mirror)
      const main = p.clone().project(source)
      close(actual.x / mirror.zoom, main.x / source.zoom)
      close(actual.y / mirror.zoom, -main.y / source.zoom)
      close(actual.z, near)
      assert.ok(
        p
          .clone()
          .setY(seaLevel - 0.02)
          .project(mirror).z < near,
      )
      assert.ok(
        p
          .clone()
          .setY(seaLevel + 0.02)
          .project(mirror).z > near,
      )
    }
  }
})

test('Only nearby wet ground in view on High or above enables a capture', () => {
  const reflection = new PlanarReflection(land)
  const cam = eye()
  assert.deepEqual(
    [0, 1, 2, 3, 4].map(q => reflection.visible(cam, q)),
    [false, false, true, true, true],
  )
  cam.lookAt(1106, 450, 746)
  assert.equal(reflection.visible(cam, 4), false)
  cam.position.y = 60
  cam.lookAt(1070, 0, 710)
  assert.equal(reflection.visible(cam, 2), false)
  assert.equal(reflection.visible(cam, 3), true)
  cam.position.y = 3900
  assert.equal(reflection.visible(cam, 4), false)
  for (const [x, z] of [sites.bridge, sites.masazir, sites.boyukshor]) {
    cam.position.set(x, 18, z)
    cam.lookAt(x, 0, z - 2)
    assert.equal(reflection.visible(cam, 2), true)
  }
  const [x, z] = sites.palace
  cam.position.set(x, 35, z)
  cam.lookAt(x, 0, z - 2)
  assert.equal(reflection.visible(cam, 2), false)
})

test('The capture restores the renderer and pending shadow update even after an interrupted draw', () => {
  const reflection = new PlanarReflection(land)
  const scene = new T.Scene()
  const key = new T.DirectionalLight()
  key.castShadow = true
  key.shadow.needsUpdate = true
  scene.add(key)
  const previous = new T.RenderTarget(64, 64)
  const original = () => {}
  let draw = original
  let target = previous
  let face = 4,
    mip = 1
  const renderer = {
    coordinateSystem: T.WebGPUCoordinateSystem,
    getDrawingBufferSize: (size: T.Vector2) => size.set(1600, 900),
    getRenderTarget: () => target,
    getActiveCubeFace: () => face,
    getActiveMipmapLevel: () => mip,
    getRenderObjectFunction: () => draw,
    setRenderObjectFunction: (fn: typeof draw) => (draw = fn),
    setRenderTarget(next: T.RenderTarget, layer = 0, level = 0) {
      target = next
      face = layer
      mip = level
    },
    render(_: T.Scene, camera: T.Camera) {
      assert.ok(camera instanceof MirrorCamera)
      assert.equal(target.width, 336)
      assert.equal(target.height, 189)
      assert.equal(key.shadow.autoUpdate, false)
      assert.equal(key.shadow.needsUpdate, false)
      assert.notEqual(draw, original)
      throw new Error('interrupted draw')
    },
  } as unknown as T.WebGPURenderer
  assert.throws(() => reflection.render(renderer, scene, eye(), 2), /interrupted draw/)
  assert.equal(draw, original)
  assert.equal(target, previous)
  assert.deepEqual([face, mip], [4, 1])
  assert.ok(key.shadow.autoUpdate && key.shadow.needsUpdate)
})

test('A reused crystal draw updates its transforms and bounds when a larger plate freezes', () => {
  const root = new T.Group()
  const patches = new Patches(land.ground, root, new PlanarReflection(land))
  const small = patches.patch('frozen', new T.Vector3(), 5)
  const crystals = small.children.find((obj): obj is T.InstancedMesh => obj instanceof T.InstancedMesh)!
  crystals.frustumCulled = false
  crystals.computeBoundingSphere()
  const oldRadius = crystals.boundingSphere!.radius
  const version = crystals.instanceMatrix.version
  const count = crystals.count
  patches.remove(small)
  const large = patches.patch('ice', new T.Vector3(1070, 0, 710), 24)
  assert.equal(crystals.parent, large)
  assert.ok(crystals.frustumCulled)
  assert.ok(crystals.count > count && crystals.instanceMatrix.version > version)
  crystals.computeBoundingSphere()
  assert.ok(crystals.boundingSphere!.radius > oldRadius * 2)
  patches.remove(large)
  assert.equal(root.children.length, 0)
})
