import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three/webgpu'
import { Chase } from '../src/chase'
import { Dragon } from '../src/dragon'
import { Collision, Flight, mapCamera } from '../src/flight'
import { Heightfield, sites } from '../src/land'

const collision = new Collision(new Heightfield())
const well = new Vector3(sites.balaxani[0], sites.balaxani[2] + 0.47 * 3.8, sites.balaxani[1])

function setup(rider = false, reduced = false, aspect = 1.6) {
  const f = new Flight(collision)
  f.rider = rider
  const camera = new PerspectiveCamera(58, aspect, 0.28, 20000)
  const chase = new Chase()
  const mouse = new Vector2(0, -0.095)
  const sight = new Raycaster()
  const tick = (dt: number, aiming = false, range = 200) => {
    chase.update(camera, f, dt, mouse, range, aiming, reduced)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sight.setFromCamera(mouse, camera)
    return sight.ray
  }
  tick(0)
  return { camera, f, mouse, tick }
}

test('The opening well and sea arrival stay under the reticle throughout the attack', () => {
  for (const aspect of [0.5, 1, 1.6, 2.4])
    for (const reduced of [false, true])
      for (const rider of [false, true]) {
        const { camera, f, mouse, tick } = setup(rider, reduced, aspect)
        const ship = new Vector3(sites.sea[0], 22 * 0.47, sites.sea[1])
        for (const target of [well, ship]) {
          if (target === ship) {
            f.pos.set(ship.x, 34, ship.z + 131)
            mouse.y = -0.082
          }
          tick(0)
          for (let i = 0; i <= 35; i++) {
            const ray = tick(1 / 30, i > 0, camera.position.distanceTo(target))
            assert.ok(ray.distanceToPoint(target) < (target === ship ? 4 : 1))
          }
        }
      }
})

test('A shoulder change preserves the selected point even away from the centre', () => {
  for (const rider of [false, true])
    for (const distance of [23, 105, 260]) {
      const { camera, mouse, tick } = setup(rider)
      mouse.set(0.64, -0.35)
      const target = tick(0).at(distance, new Vector3())
      const start = camera.position.clone()
      for (let i = 0; i < 90; i++) {
        const ray = tick(1 / 60, i < 45, camera.position.distanceTo(target))
        assert.ok(ray.distanceToPoint(target) < 1e-6)
        if (i === 44) assert.ok(camera.position.distanceTo(start) > 0.1)
      }
    }
})

test('The animated membranes leave the opening breath path clear across a wingbeat', () => {
  const { camera, tick } = setup()
  const dragon = new Dragon()
  const web = dragon.root.getObjectByName('Drake web')!
  const probe = new Raycaster()
  const mouth = new Vector3()
  dragon.root.position.copy(new Flight(collision).pos)
  for (let i = 0; i <= 40; i++) {
    const dt = 1 / 20
    tick(dt, true, camera.position.distanceTo(well))
    dragon.update(dt, {
      time: i * dt,
      grounded: false,
      walking: false,
      rider: false,
      ice: false,
      speed: 0,
      pitch: 0,
      bank: 0,
      attack: 0,
      shot: 0,
      breathing: true,
    })
    if (i < 7 || i % 2) continue
    dragon.root.updateMatrixWorld(true)
    dragon.mouth.getWorldPosition(mouth)
    for (const portion of [0.025, 0.16, 1]) {
      probe.ray.origin.copy(camera.position)
      probe.ray.direction.lerpVectors(mouth, well, portion).sub(camera.position).normalize()
      assert.equal(probe.intersectObject(web, false).length, 0, 'wing at frame ' + i)
    }
  }
})

test('Speed and bank settle consistently across refresh rates, or stay fixed in reduced motion', () => {
  for (const reduced of [false, true]) {
    const samples = [30, 60, 144].map(rate => {
      const { camera, f, tick } = setup(false, reduced)
      const rest = camera.position.clone()
      const fov = camera.fov
      f.speed = 114
      f.bank = 0.72
      for (let i = 0; i < rate / 2; i++) {
        tick(1 / rate, true)
        if (!i) assert.ok(camera.fov - fov < 1.2)
      }
      if (reduced) {
        assert.equal(camera.fov, fov)
        assert.equal(camera.rotation.z, 0)
        assert.ok(camera.position.distanceTo(rest) < 1e-6)
      } else {
        assert.ok(camera.fov - fov > 6)
        assert.ok(camera.rotation.z > 0.05 && camera.rotation.z < 0.1)
      }
      return camera
    })
    for (const camera of samples.slice(1)) {
      assert.ok(camera.position.distanceTo(samples[0].position) < 1e-6)
      assert.ok(Math.abs(camera.fov - samples[0].fov) < 1e-6)
    }
  }
})

test('The chase arm retracts at walls, eases back out and stays beneath the arch ceiling', () => {
  const { camera, f, tick } = setup()
  const wall = collision.perches[0]
  f.pos.set(wall.x, wall.y + 10, wall.z - 17)
  tick(0)
  assert.ok(camera.position.z < wall.z - 9)
  f.yaw = Math.PI
  tick(1 / 60)
  assert.ok(camera.position.distanceTo(f.pos) < 15)
  for (let i = 0; i < 45; i++) tick(1 / 60)
  assert.ok(camera.position.distanceTo(f.pos) > 25)
  for (const y of [20, 38.9]) {
    f.pos.set(sites.bridge[0], y, sites.bridge[1])
    for (const rider of [false, true]) {
      f.rider = rider
      tick(0)
      const eye = camera.position
      assert.ok(eye.y > collision.at(eye.x, eye.z, eye.y))
      assert.ok(mapCamera(eye, 0, collision).distanceTo(eye) < 0.001)
      assert.equal(mapCamera(eye, 1, collision).y, 6000)
    }
  }
})

test('The camera clears a low arch without snapping forward when the dragon exits', () => {
  for (const speed of [15, 113]) {
    const { camera, f, tick } = setup()
    const [x, z] = sites.bridge
    f.pos.set(x, 38.9, z - 78)
    f.yaw = Math.PI
    f.speed = speed
    tick(0, true)
    const previous = camera.position.clone()
    while (f.pos.z < z + 76) {
      f.pos.z += speed / 60
      tick(1 / 60, true)
      const eye = camera.position
      assert.ok(eye.y > collision.at(eye.x, eye.z, eye.y) + 0.9)
      assert.ok(eye.distanceTo(f.pos) > 28)
      assert.ok(eye.distanceTo(previous) < speed / 60 + 1)
      previous.copy(eye)
    }
  }
})

test('Dismounting leaves the boots clear of the central mount prompt and aiming is steady on foot', () => {
  const { camera, f, tick } = setup(true)
  f.land()
  const keys = new Set<string>()
  for (let i = 0; i < 180 && !f.grounded; i++) f.tick(1 / 60, keys, 0, 0)
  assert.ok(f.dismount() && f.foot)
  tick(1 / 60)
  const boot = f.pos
    .clone()
    .add(new Vector3(0.25, 0, 0))
    .project(camera)
  assert.ok(boot.x < -0.12 && boot.x > -0.5 && boot.y > -0.9)
  const eye = camera.position.clone()
  for (let i = 0; i < 40; i++) tick(1 / 60, true)
  assert.ok(camera.position.distanceTo(eye) < 1e-6)
  assert.ok(f.dismount() && !f.foot)
  tick(1 / 60)
  assert.ok(camera.position.distanceTo(f.pos) > 4)
})
