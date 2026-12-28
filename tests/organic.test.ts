import test from 'node:test'
import assert from 'node:assert/strict'
import { Mesh, Quaternion, Vector3 } from 'three/webgpu'
import { Dragon, type DragonState } from '../src/dragon'

const defaultPose: DragonState = {
  time: 0,
  grounded: false,
  rider: false,
  ice: false,
  speed: 64,
  pitch: 0,
  bank: 0,
  attack: 0,
  shot: 0,
  breathing: false,
  walking: false,
}
function tick(d: Dragon, time: number, override: Partial<DragonState> = {}, dt = 1 / 120) {
  d.update(dt, { ...defaultPose, time, ...override })
  d.root.updateMatrixWorld(true)
}
const joint = (d: Dragon, name: string) => d.root.getObjectByName(name)!
const point = (d: Dragon, name: string) => joint(d, name).getWorldPosition(new Vector3())
const heading = (d: Dragon, name: string) =>
  new Vector3(0, 0, 1).applyQuaternion(joint(d, name).getWorldQuaternion(new Quaternion())).x

test('A reticle turn reaches the skull first, then the shoulders and successive sections of the tail', () => {
  const neutral = new Dragon()
  const steering = new Dragon()
  const response = (name: string) => heading(steering, name) - heading(neutral, name)
  for (let i = -120; i <= 72; i++) {
    const t = 1 + i / 120
    tick(neutral, t)
    tick(steering, t, i < 0 ? {} : { bank: 0.7, aim: { x: -0.8, y: 0.15 } })
    if (i === 6) {
      assert.ok(response('Occiput') > 0.45)
      assert.ok(Math.abs(response('Cervical 1')) < 0.01)
    }
    if (i === 24) assert.ok(Math.abs(response('Caudal 2')) < 0.001)
    if (i === 42) {
      assert.ok(response('Cervical 8') > 0.6 && response('Cervical 1') < -0.04)
      assert.ok(response('Caudal 2') < -0.05)
      assert.ok(Math.abs(response('Caudal 16')) < 0.01)
    }
    if (i === 72) {
      assert.ok(response('Caudal 24') < -0.25)
      assert.ok(point(neutral, 'Caudal 24').distanceTo(point(steering, 'Caudal 24')) > 2)
    }
  }
  // Compare two independent refresh rates with the same continuous input.
  for (const [index, rate] of [30, 120].entries()) {
    const dragon = index === 0 ? neutral : steering
    for (let i = 0; i <= 3 * rate; i++) {
      const t = i / rate
      tick(
        dragon,
        t,
        {
          pitch: 0.42 * Math.sin(2.15 * t),
          bank: 0.67 * Math.sin(t * 2),
          aim: { x: -0.54 * Math.sin(t * 1.4), y: -0.62 * Math.sin(t) },
        },
        i ? 1 / rate : 0,
      )
    }
  }
  for (const name of ['Occiput', 'Cervical 6', 'Caudal 12', 'Caudal 24', 'Right wing wrist'])
    assert.ok(point(neutral, name).distanceTo(point(steering, name)) < 0.065, name)
})

test('Rapid reversals and tail strikes respect joint limits, rest lengths, and the two bridle attachments', () => {
  const d = new Dragon()
  const spine = d.skeleton.bones.filter(b => /^(Cervical|Caudal)/.test(b.name))
  const centre = new Vector3()
  const v = new Vector3()
  const anchor = new Vector3()
  for (let i = 0; i < 360; i++) {
    const t = 1024 + i / 60
    const sign = Math.sin(t * 3) > 0 ? 1 : -1
    const bank = 0.74 * sign,
      pitch = 0.55 * Math.sin(t * 3.17)
    d.root.rotation.set(pitch, 0, bank, 'YXZ')
    tick(
      d,
      t,
      {
        speed: 57 + 57 * Math.sin(t * 1.2),
        rider: true,
        bank,
        pitch,
        aim: { x: -sign, y: Math.sin(t) },
        breathing: i % 160 < 12,
        attack: Math.max(0, 1 - (i % 140) / 42),
      },
      1 / 60,
    )
    for (const b of spine) {
      const limit = b.name.startsWith('Caudal') ? 0.41 : 0.51
      assert.ok(Math.abs(b.quaternion.w) > Math.cos(limit / 2), b.name)
      const length = centre
        .setFromMatrixPosition(b.matrixWorld)
        .distanceTo(v.setFromMatrixPosition(b.parent!.matrixWorld))
      assert.ok(Math.abs(length - b.position.length()) < 1e-5, b.name)
    }
    for (const s of [-1, 1]) {
      const mesh = joint(d, 'Braided rein ' + s) as Mesh
      const attr = mesh.geometry.attributes.position
      for (const start of [0, attr.count - 15]) {
        centre.set(0, 0, 0)
        for (let k = 0; k < 15; k++) centre.add(v.fromBufferAttribute(attr, start + k))
        centre.divideScalar(15).applyMatrix4(mesh.matrixWorld)
        anchor.setFromMatrixPosition(joint(d, (start ? 'Bridle ring ' : 'Grip ') + s).matrixWorld)
        assert.ok(centre.distanceTo(anchor) < 1e-5)
      }
    }
  }
})

test('All twelve talons find the rotated, uneven support surface and the downhill feet bend separately', () => {
  const floor = (x: number, z: number) => 0.1 * Math.sin(4 * x) + 0.2 * z
  const d = new Dragon(floor)
  d.root.position.set(17, floor(17, -92) + 2.5, -92)
  d.root.rotation.y = 0.744
  for (let i = 0; i <= 120; i++) tick(d, i / 120, { grounded: true, speed: 0 })
  const bends: number[] = []
  for (const pair of ['fore', 'hind'])
    for (const s of [-1, 1])
      for (let i = -1; i <= 1; i++) {
        const name = 'Toe ' + pair + ' ' + (s > 0 ? 'R' : 'L') + '.' + i
        const digit = joint(d, name)
        const tip = digit.localToWorld(new Vector3(0.137 * s * i, -0.213, -0.659 + 0.097 * Math.abs(i)))
        assert.ok(Math.abs(tip.y - floor(tip.x, tip.z)) < 0.009, name)
        bends.push(digit.rotation.x)
      }
  assert.ok(Math.max(...bends) - Math.min(...bends) > 0.08)
})

test('The tail follows the rising ground behind a landing without stretching vertebrae', () => {
  for (const slope of [0.2, 0.45, 0.66, 0.9, 1.2, 1.5]) {
    const floor = (x: number, z: number) => Math.max(0, z - 1.68) * slope + 0.08 * Math.sin(x * 1.1 + z * 0.7)
    const d = new Dragon(floor)
    d.root.position.y = 2.5
    const chain = d.skeleton.bones.filter(b => b.name.startsWith('Caudal '))
    assert.equal(chain.length, 24)
    const v = new Vector3(),
      previous = new Vector3()
    for (let i = 0; i < 120; i++) {
      tick(d, i / 60, { grounded: true, clearance: 2.5, speed: 0 }, 1 / 60)
      for (const [k, joint] of chain.entries()) {
        joint.getWorldPosition(v)
        const radius = 0.13 + 0.57 * Math.exp(-(k + 1) * 0.15)
        assert.ok(v.y >= floor(v.x, v.z) + radius, 'slope ' + slope + ' at ' + joint.name)
        if (k) assert.ok(Math.abs(previous.distanceTo(v) - joint.position.length()) < 1e-5)
        previous.copy(v)
      }
    }
  }
})

test('Membrane modes vanish at the shafts, catch the wind in a glide and settle when folded', () => {
  const d = new Dragon()
  const web = joint(d, 'Drake web') as Mesh
  const skin = joint(d, 'Drake skin') as Mesh
  const { uv } = web.geometry.attributes
  const shapes = web.geometry.morphAttributes.position!
  assert.equal(shapes.length, 3)
  const ripple = () => Math.hypot(web.morphTargetInfluences![1], web.morphTargetInfluences![2])
  for (const shape of shapes) {
    let max = 0
    for (let i = 0; i < uv.count; i++) {
      const y = Math.abs(shape.getY(i))
      max = Math.max(max, y)
      if (uv.getX(i) === 0 || uv.getX(i) === 1 || uv.getY(i) === 0) assert.ok(y < 1e-6)
    }
    assert.ok(max > 0.12)
  }
  let minLung = 1,
    maxLung = 0,
    minFlex = 1,
    maxFlex = 0
  for (let i = 0; i <= 480; i++) {
    tick(d, i / 120, { speed: 0 })
    const [inhale, flex] = skin.morphTargetInfluences!
    minLung = Math.min(minLung, inhale)
    maxLung = Math.max(maxLung, inhale)
    minFlex = Math.min(minFlex, flex)
    maxFlex = Math.max(maxFlex, flex)
  }
  assert.ok(maxLung - minLung > 0.55 && maxFlex - minFlex > 0.7)
  assert.ok(ripple() < 0.3)
  for (let i = 0; i <= 120; i++) tick(d, 4 + i / 120, { speed: 110, wind: 1, breathing: true })
  assert.ok(ripple() > 0.9 && skin.morphTargetInfluences![0] < 0.16)
  for (let i = 0; i <= 180; i++) tick(d, 5 + i / 120, { grounded: true, speed: 0 })
  assert.ok(ripple() < 0.01)
})
