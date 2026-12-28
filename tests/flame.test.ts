import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { Effects } from '../src/effects'
import { curlField, jetRadius, jetSpan, marchSamples, plumeCount, pulse } from '../src/effects/flow'
import { iceLevel } from '../src/effects/patches'
import type { Breath } from '../src/effects-api'

const eye = new T.Vector3(0, 24, 28)
const beam = (ice = false, power = false, hit = true): Breath => ({
  from: new T.Vector3(0, 21, 1),
  to: new T.Vector3(42, 0, -135),
  ice,
  power,
  hit,
})
const named = (fx: Effects, title: string) => fx.root.getObjectByName('FX · ' + title)!
const lights = (fx: Effects) =>
  fx.root.children.filter((c): c is T.PointLight => c instanceof T.PointLight && c.intensity > 0)
const terrain = (x: number, z: number) => 5 + 0.036 * x - 0.072 * z

test('Boiling water throws short-lived spray and a longer-lived cloud that clears with gameplay mist', () => {
  const fx = new Effects(terrain, true)
  fx.burst('steam', new T.Vector3())
  fx.update(0.35, 0.35, eye, null, [], 3)
  assert.ok(named(fx, 'smoke').visible && named(fx, 'spark').visible)
  fx.update(1.9, 2.25, eye, null, [], 3)
  assert.ok(named(fx, 'smoke').visible)
  assert.ok(!named(fx, 'spark').visible)
  fx.update(6.75, 9, eye, null, [], 3)
  assert.ok(!named(fx, 'smoke').visible)
})

test('Shed carbon outlives the extinguished jet, clears naturally and never leaks across restarts', () => {
  const fx = new Effects(terrain, true)
  for (let i = 0; i < 8; i++) fx.update(0.04, i * 0.04, eye, beam(), [], 3)
  fx.update(0.3, 0.62, eye, null, [], 3)
  assert.ok(!named(fx, 'dragon breath').visible)
  assert.ok(named(fx, 'smoke').visible)
  fx.update(1.6, 2.22, eye, null, [], 3)
  assert.ok(!named(fx, 'smoke').visible)
  fx.update(0.1, 2.32, eye, beam(true), [], 3)
  fx.reset()
  fx.update(0.1, 2.42, eye, null, [], 3)
  for (const key of ['smoke', 'spark', 'fragments', 'dragon breath']) assert.ok(!named(fx, key).visible)
})

test('Reusable periodic 3D gas field has bounded transverse divergence after 8-bit packing', () => {
  const field = curlField()
  assert.equal(field, curlField())
  const { width: n, height, depth, data } = field.image
  assert.equal(n, 64)
  assert.equal(n, height)
  assert.equal(n, depth)
  assert.equal(field.wrapR, T.RepeatWrapping)
  assert.equal(data.length, n ** 3 * 4)
  const sample = (x: number, y: number, z: number, c: number) =>
    data[4 * ((x & (n - 1)) + n * ((y & (n - 1)) + z * n)) + c]
  let error = 0,
    activity = 0
  for (let z = 0; z < n; z += 3)
    for (let y = 0; y < n; y += 3)
      for (let x = 0; x < n; x += 3) {
        const dx = sample(x + 1, y, z, 0) - sample(x - 1, y, z, 0)
        const dy = sample(x, y + 1, z, 1) - sample(x, y - 1, z, 1)
        activity += Math.abs(dx) + Math.abs(dy)
        error += Math.abs(dx + dy)
      }
  assert.ok(activity > 25000)
  assert.ok(error / activity < 0.065, 'the curl field should conserve flow to packing precision')
})

test('Nozzle matches the mouth, plume broadens with distance and all quality levels have a bounded sample count', () => {
  for (let q = 0; q < 5; q++) {
    assert.ok(marchSamples[q] >= 10 && marchSamples[q] <= 48)
    if (q > 0) assert.ok(marchSamples[q] > marchSamples[q - 1])
  }
  for (const d of [0.2, 4, 60, 210, 500]) {
    const standard = jetSpan(d, false),
      upgraded = jetSpan(d, true)
    assert.equal(jetRadius(standard, 0), 0.42)
    assert.ok(jetRadius(standard, 0.7) > jetRadius(standard, 0.15))
    assert.ok(jetRadius(standard, 1) < jetRadius(upgraded, 1))
    assert.ok(jetRadius(upgraded, 1) < 14)
    assert.ok(pulse(d, 1) > 0.75 && pulse(d, 1) < 1.25)
  }
})

test('Volume aligns with vertical, grazing, and reversed aim, dissipates after release, and resets without residual light', () => {
  const fx = new Effects(terrain, true)
  const b = beam()
  const jet = named(fx, 'dragon breath') as T.Mesh
  for (const target of [
    [0, 40, 1],
    [0, -1, 1],
    [-80, 21, 1],
    [80, 21, 1],
    [0.01, -4, 1],
  ]) {
    b.to.fromArray(target)
    fx.update(1 / 60, 1, eye, b, [], 3)
    assert.ok(jet.visible)
    assert.ok(jet.position.equals(b.from))
    assert.ok(jet.localToWorld(new T.Vector3(0, 0, 1)).distanceTo(b.to) < 1e-5)
    assert.ok(jet.matrixWorld.elements.every(Number.isFinite))
  }
  fx.update(0.06, 1.06, eye, null, [], 3)
  assert.ok(jet.visible)
  assert.equal(lights(fx).length, 0)
  fx.update(0.2, 1.26, eye, null, [], 3)
  assert.ok(!jet.visible)
  b.to.copy(b.from)
  fx.update(0.01, 1.27, eye, b, [], 3)
  assert.ok(!jet.visible)
  assert.equal(lights(fx).length, 0)
  fx.update(0.01, 1.28, eye, beam(), [], 3)
  fx.reset()
  assert.ok(!jet.visible)
  assert.equal(lights(fx).length, 0)
})

test('Travelling lights flicker and respect impact, element and renderer budgets', () => {
  for (const clustered of [false, true]) {
    const fx = new Effects(terrain, clustered)
    const b = beam(false, true)
    fx.update(0.02, 1, eye, b, [], 4)
    const active = lights(fx)
    assert.equal(active.length, clustered ? 7 : 3)
    assert.ok(active[1].position.distanceTo(b.to) < 3)
    assert.ok(active[1].color.r > active[1].color.b)
    const before = active[2].position.clone(),
      power = active[2].intensity
    fx.update(0.02, 1.02, eye, b, [], 4)
    assert.ok(active[2].position.distanceTo(before) > 1)
    assert.notEqual(active[2].intensity, power)
    fx.update(0.02, 1.04, eye, beam(true, false, false), [], 4)
    const cold = lights(fx)
    assert.equal(cold.length, active.length - 1)
    assert.ok(cold.every(v => v.color.b > v.color.r))
    const impactSocket = b.to.clone().add(new T.Vector3(0, 2, 0))
    assert.ok(cold.every(v => !v.position.equals(impactSocket)))
    assert.ok(named(fx, 'fragments').visible)
  }
})

test('Nearest oil flames use pooled volumes. Distant sources and small torches retain instanced detail', () => {
  const fx = new Effects(terrain, true)
  const fires = Array.from({ length: 12 }, (_, i) => ({
    pos: new T.Vector3(i * 9, 0, 2),
    height: i < 2 ? 2 : 14,
  }))
  const columns = () => fx.root.children.filter(c => c.visible && c.name === 'FX · oil volume')
  const count = fx.root.children.length
  for (let quality = 0; quality < 5; quality++) {
    fx.update(0.02, quality + 1, eye, null, fires, quality)
    assert.equal(columns().length, plumeCount[quality])
    assert.ok(columns().every(c => c.position.x >= 18))
    assert.equal(fx.root.children.length, count)
  }
  fx.update(0.02, 10, new T.Vector3(0, 670, 0), null, fires, 4)
  assert.equal(columns().length, 0)
  assert.ok(named(fx, 'flame').visible)
})

test('Ground decals follow the same heightfield triangles, ice has a raised top and submerged rim, and cooling stops spawning smoke', () => {
  const fx = new Effects(terrain, true)
  const initial = fx.root.children.length
  const at = new T.Vector3(14, terrain(14, -13), -13)
  const char = fx.patch('glass', at, 12)
  const floe = fx.patch('ice', new T.Vector3(-25, 0, 7), 24)
  const positions = (obj: T.Object3D) => (obj as T.Mesh).geometry.getAttribute('position')
  const p = positions(char.children[0])
  for (let i = 0; i < p.count; i++) {
    const expected = terrain(p.getX(i) + at.x, p.getZ(i) + at.z)
    assert.ok(Math.abs(p.getY(i) + at.y - expected - 0.053) < 1e-5)
  }
  assert.ok(Math.abs(positions(floe.children[0]).getY(0) - iceLevel) < 1e-5)
  assert.ok(positions(floe.children[1]).getY(1) < 0)
  assert.ok(floe.children.some(c => c instanceof T.InstancedMesh))
  fx.update(0.05, 1, eye, null, [], 2)
  assert.ok(named(fx, 'smoke').visible)
  fx.update(12, 13, eye, null, [], 2)
  assert.ok(!named(fx, 'smoke').visible)
  fx.removePatch(char)
  fx.removePatch(floe)
  assert.equal(fx.root.children.length, initial)
})
