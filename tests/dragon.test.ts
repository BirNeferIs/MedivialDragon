import test from 'node:test'
import assert from 'node:assert/strict'
import { MeshStandardMaterial, SkinnedMesh, Vector3 } from 'three/webgpu'
import { Dragon } from '../src/dragon'
import { Rein } from '../src/dragon/reins'
import { synthesize, type Effect } from '../src/sound/foley'

test('Every animated dragon vertex is bound to the shared 120-bone skeleton', () => {
  const dragon = new Dragon()
  assert.equal(dragon.skeleton.bones.length, 120)
  let count = 0
  for (const part of dragon.root.children) {
    if (!(part instanceof SkinnedMesh)) continue
    assert.equal(part.skeleton, dragon.skeleton)
    const { skinIndex: indices, skinWeight: weights, position } = part.geometry.attributes
    count += position.count
    assert.equal(indices.count, position.count)
    assert.equal(weights.count, position.count)
    for (let j = 0; j < position.count; j++) {
      const sum = weights.getX(j) + weights.getY(j) + weights.getZ(j) + weights.getW(j)
      assert.ok(Math.abs(sum - 1) < 1e-4)
      assert.ok(
        indices.getX(j) < 120 && indices.getY(j) < 120 && indices.getZ(j) < 120 && indices.getW(j) < 120,
      )
    }
  }
  assert.ok(count > 10000)
  for (let i = 0; i < 130; i++) {
    const ice = i > 63,
      rider = i % 2 === 0,
      walking = i > 115
    dragon.update(1 / 60, {
      time: i / 60,
      ice,
      rider,
      walking,
      shot: 0,
      grounded: walking,
      speed: 110,
      pitch: 0.42,
      bank: Math.sin(i / 3),
      breathing: true,
      attack: i / 130,
    })
    dragon.root.updateMatrixWorld(true)
    assert.equal(dragon.root.name, ice ? 'Glacies' : 'Ignis')
    assert.equal(dragon.knight.visible, rider && !walking)
    assert.ok(dragon.mouth.getWorldPosition(new Vector3()).toArray().every(Number.isFinite))
    for (const b of dragon.skeleton.bones) assert.ok(b.matrixWorld.elements.every(Number.isFinite))
  }
})

test('Both Verlet braids stay attached to moving hands and rings under alternating turns', () => {
  for (const side of [-1, 1]) {
    const rein = new Rein(side, new MeshStandardMaterial())
    const hand = new Vector3(0.46 * side, 2, 0),
      ring = new Vector3(0.72 * side, 1.4, -5)
    const points = rein.mesh.geometry.getAttribute('position')
    const average = (start: number) => {
      const center = new Vector3()
      for (let i = 0; i < 15; i++) center.add(new Vector3().fromBufferAttribute(points, start + i))
      return center.divideScalar(15)
    }
    for (let i = 0; i < 180; i++) {
      ring.y = 1.6 + Math.sin(i / 20) * 0.22
      hand.x = side * 0.46 + Math.cos(i / 14) * 0.12
      rein.update(1 / 60, i / 60, 111, Math.sin(i / 18) * 0.82, hand, ring)
      assert.ok(average(0).distanceTo(hand) < 1e-5)
      assert.ok(average(points.count - 15).distanceTo(ring) < 1e-5)
    }
    assert.ok(points.array.every(Number.isFinite))
  }
})

test('Every procedural sound cue yields audible finite samples within digital full scale', () => {
  const cues: Effect[] = [
    'start',
    'ice',
    'fire',
    'arrow',
    'roar',
    'oil',
    'land',
    'step',
    'sandStep',
    'impact',
    'collapse',
    'splash',
    'membrane',
    'smash',
    'steam',
    'hit',
    'quest',
    'click',
    'shock',
    'reins',
    'launch',
    'wing',
    'crack',
    'shard',
  ]
  for (const cue of cues) {
    const buffer = synthesize(cue)
    assert.ok(
      buffer.every(n => Number.isFinite(n) && Math.abs(n) <= 1),
      cue,
    )
    assert.ok(
      buffer.some(n => Math.abs(n) > 0.03),
      cue,
    )
  }
})
