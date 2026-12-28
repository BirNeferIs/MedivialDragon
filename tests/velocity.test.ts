import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { FlightMotion } from '../src/effects/velocity'
import { windSpeed } from '../src/flight'

test('Only a forward rush opens the shutter, and disabling it clears the next frame', () => {
  const motion = new FlightMotion(new T.PerspectiveCamera())
  const lens = motion.shutter.value
  for (const speed of [-100, -13, 0, 10, windSpeed(false, Math.PI, 1) * 0.52]) {
    motion.update(speed, 0.4, true)
    assert.equal(lens.x, 0)
  }
  let previous = 0
  for (const speed of [68, 75, 85, 95, 110, 122]) {
    motion.update(speed, 0, true)
    assert.ok(lens.x > previous && lens.x - previous < 0.3)
    previous = lens.x
  }
  motion.update(250, 1, true)
  assert.equal(lens.x, previous)
  const turn = lens.y
  motion.update(122, -1, true)
  assert.equal(lens.y, -turn)
  assert.ok(turn > 0 && turn < 0.15)
  motion.update(122, -1, false)
  assert.equal(lens.x, 0)
  motion.update(122, 0, true)
  assert.equal(lens.x, previous)
  assert.equal(lens.y, 0)
  motion.update(0, 0, true)
  assert.equal(lens.x, 0)
})

test('View rays recover the banked horizon and the dragon volume on either graphics backend', () => {
  const camera = new T.PerspectiveCamera(67, 1, 0.28, 20000)
  const motion = new FlightMotion(camera)
  const dragon = new T.Vector3(-150, 70, -10)
  for (const system of [T.WebGPUCoordinateSystem, T.WebGLCoordinateSystem])
    for (const aspect of [0.55, 1.6, 2.4])
      for (const rider of [false, true]) {
        camera.coordinateSystem = system
        camera.aspect = aspect
        camera.position.copy(dragon).add(rider ? new T.Vector3(1, 3, 3) : new T.Vector3(2, 11, 29))
        camera.rotation.set(-0.19, 0.09, 0.11, 'YXZ')
        camera.updateProjectionMatrix()
        camera.updateMatrixWorld()
        motion.update(115, 0.72, true, dragon)
        const lens = motion.shutter.value
        const focus = motion.focus.value
        const center = new T.Vector3(focus.x, focus.y, focus.z)
        for (const side of [-1, 1]) {
          const horizon = camera.position.clone().add(new T.Vector3(80 * side, 0, -150))
          const wing = dragon.clone().add(new T.Vector3(14 * side, 1, -3))
          for (const point of [horizon, wing]) {
            const screen = point.clone().project(camera)
            const ray = new T.Vector3(0.5 * screen.x * lens.z, -0.5 * screen.y * lens.w, -1)
            const depth = -point.clone().applyMatrix4(camera.matrixWorldInverse).z
            const drop = ray.dot(motion.down.value) * depth
            assert.ok(Math.abs(drop - (camera.position.y - point.y)) < 1e-8)
            assert.equal(ray.multiplyScalar(depth).distanceToSquared(center) < focus.w, point === wing)
          }
        }
      }
})
