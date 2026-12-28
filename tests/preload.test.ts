import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { finishWarmup, profileScale, warmup } from '../src/warmup'
import { levels } from '../src/settings'
import { Realm } from '../src/realm'
import { Dragon } from '../src/dragon'
import { Rivals } from '../src/race/rivals'
import { RaceMarkers } from '../src/race/markers'
import { Effects } from '../src/effects'
import { Heightfield } from '../src/land'
import { Collision, Flight } from '../src/flight'
import { Combat } from '../src/combat'
import { Journey } from '../src/journey'
import type { Look } from '../src/grade'

test('Five presets preserve the original render scales and high-DPI limit', () => {
  const ratios = (density: number) => levels.map((_, i) => profileScale(i, density))
  assert.deepEqual(ratios(1), [0.69, 0.85, 1, 1.25, 1.5])
  assert.deepEqual(ratios(0.75), ratios(1))
  assert.deepEqual(ratios(2), [1.38, 1.7, 1.85, 1.85, 1.85])
})

function models() {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera()
  const land = new Heightfield()
  const collision = new Collision(land)
  const realm = new Realm(collision)
  const player = new Flight(collision)
  const dragon = new Dragon()
  dragon.footKnight.visible = false
  const rivals = new Rivals(dragon)
  const gates = new RaceMarkers()
  const fx = new Effects(land.ground, true)
  const silent = { start() {}, configure() {}, update() {}, play() {} }
  const combat = new Combat(realm, player, fx, silent, new Journey(false), () => {})
  scene.add(realm.root, dragon.root, dragon.footKnight, rivals.root, gates.root, combat.root)
  fx.prewarm(scene)
  return { scene, camera, realm, combat, dragon, gates, rivals }
}

const source = models()

function snapshot(o: T.Object3D) {
  return [
    o.visible,
    o.frustumCulled,
    o.castShadow,
    o.receiveShadow,
    o instanceof T.LOD && o.autoUpdate,
    o instanceof T.Mesh && o.material.uuid,
    (o instanceof T.Mesh || o instanceof T.Sprite) && o.geometry.drawRange.count,
    (o instanceof T.InstancedMesh || o instanceof T.Sprite) && o.count,
  ]
}

for (const interrupted of [false, true]) {
  const outcome = interrupted ? 'after an interrupted mirror compile' : 'before the first frame'
  test('Loading warms hidden models and restores the live scene ' + outcome, async t => {
    const { scene, camera, realm, combat, dragon, gates, rivals } = source
    const original = new Map<T.Object3D, ReturnType<typeof snapshot>>()
    scene.traverse(o => original.set(o, snapshot(o)))
    const originalTime = realm.life.actors.map(a => [a.hp, a.burning, a.frozen, ...a.root.position])
    const sizes: number[][] = []
    const grid = { isClusteredLightsNode: true, setSize: (w: number, h: number) => sizes.push([w, h]) }
    const initial = new T.RenderTarget(16, 16)
    let target = initial,
      face = 2,
      mip = 3,
      disposed = false
    const events: string[] = []
    const renderer = {
      backend: { isWebGPUBackend: true },
      lighting: { getNode: () => grid },
      getSize: (v: T.Vector2) => v.set(1200, 800),
      getDrawingBufferSize: (v: T.Vector2) => v.set(828, 552),
      getRenderTarget: () => target,
      getActiveCubeFace: () => face,
      getActiveMipmapLevel: () => mip,
      setRenderTarget(next: T.RenderTarget, layer = 0, level = 0) {
        target = next
        face = layer
        mip = level
      },
      async compileAsync(world: T.Scene, cam: T.Camera) {
        events.push('reflection')
        assert.equal(world, scene)
        assert.equal(cam, camera)
        assert.equal(target.samples, 0)
        assert.equal(target.texture.type, T.HalfFloatType)
        target.addEventListener('dispose', () => (disposed = true))
        if (interrupted) throw Error('interrupted')
      },
    } as unknown as T.WebGPURenderer
    const look = {
      world: {
        async compileAsync(r: T.WebGPURenderer) {
          events.push('compile')
          assert.equal(r, renderer)
          const all = new Set<T.Object3D>()
          scene.traverseVisible(o => all.add(o))
          for (const o of [
            dragon.footKnight,
            dragon.knight,
            rivals.root,
            gates.root,
            realm.ruinTemplate(true),
            realm.ruinTemplate(false),
          ])
            assert.ok(all.has(o))
          for (const name of [
            'Drake horn',
            'Drake crystal',
            'Braided rein -1',
            'Crimson cloak',
            'Çöl otu',
            'FX · dragon breath',
            'FX · ice',
            'Prewarm · charring',
            'house-lod-0',
            'house-lod-1',
            'house-lod-2',
          ])
            assert.ok(
              [...all].some(o => o.name === name),
              name,
            )
          assert.ok([...all].some(o => o instanceof T.Mesh && o.material === combat.frost))
          assert.ok(realm.life.actors.some(a => a.frozen))
          assert.ok(realm.life.actors.some(a => a.burning))
          for (const kind of ['camel', 'villager']) {
            const models = realm.life.actors.filter(a => a.kind === kind)
            const geometry = (a: (typeof models)[number]) =>
              (a.root.getObjectByProperty('isMesh', true) as T.Mesh).geometry.uuid
            const normal = models.filter(a => all.has(a.root) && !a.frozen && !a.burning)
            assert.deepEqual(new Set(normal.map(geometry)), new Set(models.map(geometry)))
          }
          for (const o of all) {
            if (o instanceof T.InstancedMesh || o instanceof T.Sprite) assert.equal(o.count, 1)
            if (o instanceof T.Mesh) {
              assert.equal(o.geometry.drawRange.count, 3)
              assert.equal(o.frustumCulled, false)
            }
          }
        },
      },
      simple: { render: () => events.push('plain') },
      pipeline: { render: () => events.push('graded') },
    } as unknown as Look
    const paint = globalThis.requestAnimationFrame
    t.after(() => {
      if (paint) globalThis.requestAnimationFrame = paint
      else Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
    })
    globalThis.requestAnimationFrame = cb => {
      cb(0)
      return 0
    }
    const percentages: number[] = []
    const ready = warmup(renderer, scene, camera, realm, look, combat, pct => percentages.push(pct))
    if (interrupted) await assert.rejects(ready, /interrupted/)
    else await ready
    assert.deepEqual(events, ['compile', 'plain', 'reflection', ...(interrupted ? [] : ['graded'])])
    assert.deepEqual(sizes, [
      [1800, 1200],
      [828, 552],
    ])
    assert.ok(
      percentages.length > 2 && percentages.every((n, i) => n < 100 && (i === 0 || percentages[i - 1] < n)),
    )
    assert.equal(target, initial)
    assert.deepEqual([face, mip, disposed], [2, 3, true])
    for (const [o, state] of original) assert.deepEqual(snapshot(o), state, o.name)
    assert.equal(realm.ruinTemplate(false).parent, null)
    assert.equal(realm.ruinTemplate(true).parent, null)
    assert.deepEqual(
      realm.life.actors.map(a => [a.hp, a.burning, a.frozen, ...a.root.position]),
      originalTime,
    )
  })
}

test('The projectile pool reuses both layouts without ghost draws after a restart', () => {
  const { combat } = source
  const from = new T.Vector3(150, 500, 10)
  const to = from.clone().addScalar(5)
  const shoot = () => {
    for (const friendly of [true, false, false]) combat.shoot(from, to, friendly)
    return combat.bolts.map(b => b.mesh)
  }
  const first = shoot()
  assert.equal(new Set(first).size, 3)
  assert.ok(first.every(m => m.visible))
  combat.reset()
  assert.ok(first.every(m => !m.visible))
  const next = shoot()
  next.forEach((m, i) => assert.equal(m, first[i]))
  for (const b of combat.bolts) b.ttl = 0
  combat.update(0.015)
  assert.ok(first.every(m => !m.visible))
  assert.equal(combat.bolts.length, 0)
})

test('Ready waits for submitted work on both backends and releases the WebGL fence', async t => {
  let release!: () => void
  const pending = new Promise<void>(resolve => (release = resolve))
  const gpu = { backend: { device: { queue: { onSubmittedWorkDone: () => pending } } } }
  let done = false
  const ready = finishWarmup(gpu as unknown as T.WebGPURenderer).then(() => (done = true))
  await Promise.resolve()
  assert.equal(done, false)
  release()
  await ready
  assert.equal(done, true)

  const calls: string[] = []
  const fence = {}
  const paint = globalThis.requestAnimationFrame
  t.after(() => {
    if (paint) globalThis.requestAnimationFrame = paint
    else Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
  })
  globalThis.requestAnimationFrame = cb => {
    calls.push('yield')
    cb(0)
    return 0
  }
  const results = [0, 1, 2]
  const gl = {
    TIMEOUT_EXPIRED: 0,
    WAIT_FAILED: 2,
    fenceSync: () => fence,
    flush: () => calls.push('flush'),
    clientWaitSync(sync: unknown, flags: number, timeout: number) {
      assert.equal(fence, sync)
      assert.equal(flags, 0)
      assert.equal(timeout, 0)
      calls.push('poll')
      return results.shift()
    },
    deleteSync: () => calls.push('delete'),
  }
  const renderer = { backend: {}, getContext: () => gl } as unknown as T.WebGPURenderer
  await finishWarmup(renderer)
  assert.deepEqual(calls, ['flush', 'poll', 'yield', 'poll', 'delete'])
  calls.length = 0
  await assert.rejects(finishWarmup(renderer), /WebGL failed/)
  assert.deepEqual(calls, ['flush', 'poll', 'delete'])
})
