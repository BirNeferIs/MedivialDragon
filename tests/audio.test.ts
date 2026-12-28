import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3 } from 'three/webgpu'
import { landscape, sites } from '../src/land'
import {
  Listener,
  crossesPhase,
  fireLevel,
  nearbyFire,
  peakCurve,
  soundSpeed,
  surfLevel,
} from '../src/sound/acoustics'
import { synthesize, type Effect } from '../src/sound/foley'

test('A source keeps its ear-space bearing through combined yaw, pitch and bank', () => {
  const ear = new Listener()
  const pos = new Vector3(93, 45, -121)
  const local = new Vector3(-14, 8, -31)
  for (let i = 0; i <= 24; i++) {
    const turn = new Euler(Math.sin(i) * 0.9, i * 0.54, Math.cos(i) * 0.28, 'YXZ')
    ear.face(pos, 1 / 60, turn.y, turn.x, turn.z)
    ear.locate(local.clone().applyEuler(turn).add(pos))
    assert.ok(local.distanceTo(new Vector3(ear.x, ear.y, ear.z)) < 1e-10)
    assert.ok(Math.abs(ear.distance - local.length()) < 1e-10)
    assert.equal(ear.doppler, 1)
  }
})

test('Doppler follows vertical travel, ignores teleports and stays bounded in a dive', () => {
  const ear = new Listener()
  const source = new Vector3()
  const pos = new Vector3(0, 101, 0)
  const move = (height: number) => {
    ear.face(pos.setY(height), 1 / 60, 0, 0, 0)
    ear.locate(source)
    return ear.doppler
  }
  assert.equal(move(101), 1)
  assert.equal(move(100), 1 + 60 / soundSpeed)
  assert.equal(move(101), 1 - 60 / soundSpeed)
  assert.equal(move(99), 1.26)
  assert.equal(move(842), 1)
  assert.equal(move(0), 1)
  assert.equal(ear.z, -1)
})

test('Ground fire follows the closest audible hearth and loses extinguished sources', () => {
  const lamp = { pos: new Vector3(22, 0, 0), height: 1 }
  const hearth = { pos: new Vector3(32, 0, 0), height: 7 }
  const roof = { pos: new Vector3(32, 40, 0), height: 7 }
  const fires = [lamp, roof, hearth]
  const pos = new Vector3()
  assert.equal(nearbyFire(pos, fires), hearth)
  assert.equal(nearbyFire(pos.setY(35), fires), roof)
  roof.height = 0
  assert.equal(nearbyFire(pos, fires), hearth)
  assert.equal(nearbyFire(pos.setY(190), fires), undefined)
  assert.equal(nearbyFire(pos.setY(0), []), undefined)
  assert.equal(fireLevel(0, 0), 0)
  assert.ok(fireLevel(10, 7) > fireLevel(50, 7))
  assert.equal(fireLevel(110, 7), 0)
})

test('Surf follows both shores, recedes at altitude and subsides over salt lakes', () => {
  const level = ([x, z]: readonly number[], y = 4) => surfLevel({ x, y, z }, landscape(x, z))
  assert.ok(level(sites.shah) > 0.6)
  assert.ok(level([0, -1200]) > 0.4)
  assert.ok(level(sites.sea) > level(sites.masazir))
  assert.ok(level(sites.masazir) > 0)
  assert.equal(level(sites.village), 0)
  assert.equal(level(sites.sea, 100), 0)
})

test('Dropped frames preserve a single shoulder and membrane impulse per wing beat', () => {
  for (const fps of [15, 30, 60, 144]) {
    const events: number[] = []
    let previous = 0
    for (let frame = 1; frame <= 8 * fps; frame++) {
      const phase = (frame * Math.PI) / fps
      for (const impulse of [2.43, 3.49]) if (crossesPhase(previous, phase, impulse)) events.push(impulse)
      previous = phase
    }
    assert.deepEqual(events, [2.43, 3.49, 2.43, 3.49, 2.43, 3.49, 2.43, 3.49])
  }
  assert.equal(crossesPhase(7.2, 0.42, 2.43), false)
})

test('New effects are bounded and collapse separates cracking, stone impacts and decay', () => {
  const cues: Effect[] = ['fire', 'membrane', 'splash', 'impact', 'collapse']
  for (const cue of cues) {
    const samples = synthesize(cue)
    assert.ok(
      samples.every(sample => Number.isFinite(sample) && Math.abs(sample) <= 0.91),
      cue,
    )
    assert.equal(samples[0], 0)
    assert.ok(Math.abs(samples[samples.length - 1]) < 0.001)
    const rms = (start: number, end: number) => {
      const block = samples.subarray(24000 * start, 24000 * end)
      return Math.sqrt(block.reduce((sum, v) => sum + v * v, 0) / block.length)
    }
    assert.ok(rms(0, 0.2) > 0.06, cue)
    if (cue === 'collapse') {
      assert.ok(rms(1.25, 1.65) > rms(0.28, 0.51))
      assert.ok(rms(2.1, 2.5) > 0.02)
      assert.ok(rms(3, 3.2) < 0.015)
    }
  }
})

test('Peak guard leaves quiet signals untouched and reserves headroom for overlapping transients', () => {
  const curve = peakCurve()
  for (let i = 0; i < curve.length; i++) {
    const input = (2 * i) / (curve.length - 1) - 1
    if (Math.abs(input) < 0.78) assert.equal(curve[i], input)
    else assert.ok(Math.abs(curve[i]) <= 0.89)
    if (i > 0) assert.ok(curve[i] >= curve[i - 1])
    assert.equal(curve[i] + curve[curve.length - 1 - i], 0)
  }
})
