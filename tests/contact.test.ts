import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three/webgpu'
import { Dragon } from '../src/dragon'
import { plan, type Building } from '../src/flight'
import { Contacts } from '../src/geography/contact'
import { ContactProjection } from '../src/geography/contact-projection'
import { Heightfield, sites } from '../src/land'
import { Life } from '../src/life'

const land = new Heightfield()
const buildings = plan(land)
const empty = new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial(), 0)
const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
function heights(contacts: Contacts, b: Building, x: number, z: number) {
  ray.ray.origin.set(b.x + x, 600, b.z + z)
  return ray.intersectObject(contacts.root).map(hit => hit.point.y - b.y)
}

test('Ribbons leave both city gates, the cistern shaft and all tenement entrances open', () => {
  const contacts = new Contacts(land, buildings, [], empty)
  for (const b of buildings) {
    const open = (u: number, v: number, w: number, d: number) => {
      const n = Math.ceil(8 * d)
      for (const dx of [-w, 0, w])
        for (let step = 0; step <= n; step++) {
          const z = v - d + (2 * d * step) / n
          assert.deepEqual(heights(contacts, b, u + dx, z), [], b.kind + ' ' + [u + dx, z])
        }
    }
    contacts.update(new T.Vector3(b.x, b.y + 4, b.z), 2)
    switch (b.kind) {
      case 'city':
        open(0, 68, 7.49, 10)
        open(21, 68, 7.49, 10)
        break
      case 'palace':
        open(0, 68, 7.49, 10)
        break
      case 'ovdan':
        open(0, -4.17, 5.02, 2.79)
        open(0, -4.17, 4.05, 2.79)
        open(0, 4.84, 2.29, 7.4)
        assert.ok(heights(contacts, b, 3, 5).length)
        break
      case 'house':
        open(0, 6.3, 1.04, 1.3)
        open(-0.48, 1.16, 1, 0.37)
        assert.ok(heights(contacts, b, 4, 6.59).length)
        break
      case 'caravanserai':
        open(0, 19.4, 4.53, 6.8)
        break
      case 'temple':
        open(0, 24, 3.49, 7)
        break
      case 'square':
      case 'round':
        open(0, 16, 1.56, 1.95)
    }
  }
})

test('A tilted stone and a moving hoof follow the exact terrain triangles across cell edges', () => {
  const layer = new ContactProjection(land)
  const x = 78.63,
    z = 313.09
  const matrix = new T.Matrix4().compose(
    new T.Vector3(x, land.ground(x, z) - 3, z),
    new T.Quaternion().setFromEuler(new T.Euler(-0.53, -2.23, 0.1, 'YXZ')),
    new T.Vector3(9.6, 6, 5),
  )
  layer.rock(matrix)
  const staticEnd = layer.count
  layer.seal()
  layer.begin(200)
  layer.include(0, staticEnd)
  layer.oval(75.12, 312.72, 0.34, 0.59, 0.32, 0.27)
  layer.end()
  const { geometry, material } = layer.mesh
  assert.equal(material.depthWrite, false)
  assert.equal(material.fog, false)
  assert.equal(layer.mesh.castShadow, false)
  assert.ok(staticEnd > 16 && layer.count > staticEnd + 4)
  const pos = geometry.getAttribute('position')
  const ids = geometry.getIndex()!
  const v = new T.Vector3(),
    center = new T.Vector3()
  for (let i = 0; i < geometry.drawRange.count; i += 3) {
    center.setScalar(0)
    for (let j = 0; j < 3; j++) {
      const index = ids.getX(i + j)
      assert.ok(index < layer.count)
      center.add(v.fromBufferAttribute(pos, index))
    }
    center.multiplyScalar(1 / 3)
    assert.ok(Math.abs(land.ground(center.x, center.z) - center.y) < 0.0001)
  }
  // One contiguous moving range, never an upload of all the static cliffs.
  assert.ok(pos instanceof T.InterleavedBufferAttribute)
  assert.deepEqual(pos.data.updateRanges, [
    { start: staticEnd * pos.data.stride, count: (layer.count - staticEnd) * pos.data.stride },
  ])
})

test('Boots touch raised paving, follow their joint and retire on death or collapse', () => {
  for (const kind of ['house', 'caravanserai'] as const) {
    const b = { ...buildings.find(b => b.kind === kind)! }
    const v = kind === 'house' ? 3.21 : 5.8
    const base = kind === 'house' ? 0.13 : 0.21
    const life = new Life(land.ground)
    const actor = life.add('villager', b.x, b.z + v, b.y + base)
    const contacts = new Contacts(land, [b], life.actors, empty)
    const eye = new T.Vector3(b.x, b.y + 3, b.z + v + 2)
    const refresh = () => contacts.update(eye, 2)
    refresh()
    const soles = heights(contacts, b, -0.11, v)
    assert.ok(soles.length >= 2 && soles.every(h => Math.abs(h - base) < 0.0001))
    const mesh = contacts.root.children[0] as T.Mesh
    const pos = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()!.getX(mesh.geometry.drawRange.count - 12)
    const original = pos.getZ(index)
    const indices = mesh.geometry.getIndex()!.version
    actor.root.getObjectByName('leg0')!.rotation.x = 0.42
    refresh()
    assert.ok(Math.abs(pos.getZ(index) - original) > 0.12)
    assert.equal(mesh.geometry.getIndex()!.version, indices)
    actor.dead = true
    refresh()
    assert.deepEqual(heights(contacts, b, 0, v), [])
    const prop = kind === 'house' ? [0.32, -4.56] : [2.2, 0]
    assert.ok(heights(contacts, b, prop[0], prop[1]).length)
    b.broken = true
    refresh()
    assert.equal(heights(contacts, b, prop[0], prop[1]).filter(h => h > 0.1).length, 0)
    const rubbleEdge = kind === 'house' ? 7.57 : 28.78
    assert.ok(heights(contacts, b, rubbleEdge, 1).length)
    b.broken = false
    refresh()
    assert.ok(heights(contacts, b, prop[0], prop[1]).length)
  }
})

test('The five profiles share one batch, cull at altitude and never stamp open water', () => {
  const [x, z, y] = sites.balaxani
  const rocks = new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial(), 2)
  rocks.setMatrixAt(0, new T.Matrix4().makeScale(2, 2, 2).setPosition(x, y - 0.38, z))
  rocks.setMatrixAt(1, new T.Matrix4().makeTranslation(sites.sea[0], -0.1, sites.sea[1]))
  const contacts = new Contacts(land, [], [], rocks)
  assert.equal(contacts.root.children.length, 1)
  const g = (contacts.root.children[0] as T.Mesh).geometry
  const eye = new T.Vector3()
  const reach: number[] = []
  for (let q = 0; q < 5; q++) {
    let height = 0
    for (; height < 400; height += 10) {
      contacts.update(eye.set(x, y + height, z), q)
      if (!g.drawRange.count) break
    }
    assert.ok(height > 0 && height > (reach[q - 1] ?? 0))
    reach.push(height)
    contacts.update(eye.set(sites.sea[0], 3, sites.sea[1]), q)
    assert.equal(g.drawRange.count, 0)
    contacts.update(eye.set(x, 5800, z), q)
    assert.equal(contacts.root.visible, false)
  }
})

test('Both articulated boots follow the soles on the inn floor and lift off during a run', () => {
  const inn = buildings.find(b => b.kind === 'caravanserai')!
  const dragon = new Dragon(land.floor)
  dragon.root.visible = false
  const knight = dragon.footKnight
  knight.position.set(inn.x, inn.y + 0.21, inn.z + 5.8)
  knight.rotation.y = 0.72
  const contacts = new Contacts(land, [inn], [], empty, dragon)
  const g = (contacts.root.children[0] as T.Mesh).geometry
  const pos = g.getAttribute('position'),
    strength = g.getAttribute('contactStrength')
  const boots = knight.getObjectsByProperty('name', 'Boot')
  assert.equal(boots.length, 2)
  let down = 0,
    raised = 0
  for (let i = 0; i < 45; i++) {
    dragon.update(1 / 60, {
      time: i / 60,
      walking: true,
      shot: 0,
      speed: i ? 10 : 0,
      rider: true,
      ice: false,
      pitch: 0,
      bank: 0,
      grounded: false,
      breathing: false,
      attack: 0,
    })
    contacts.update(knight.position, 2)
    for (const boot of boots) {
      const sole = boot.localToWorld(new T.Vector3(0, -0.115, -0.067))
      let alpha = 0
      for (let j = 0; j < g.drawRange.count; j += 6) {
        const id = g.getIndex()!.getX(j)
        const dx = (pos.getX(id) + pos.getX(id + 2)) / 2 - sole.x
        const dz = (pos.getZ(id) + pos.getZ(id + 2)) / 2 - sole.z
        if (Math.hypot(dx, dz) > 0.0001) continue
        assert.ok(Math.abs(pos.getY(id) - knight.position.y) < 0.0001)
        alpha = strength.getX(id)
      }
      if (sole.y < knight.position.y + 0.01) {
        assert.ok(alpha > 0.38)
        down++
      }
      if (sole.y > knight.position.y + 0.21) {
        // The ankle rolls the toe down in flight. The sole can still be
        // below the full fade distance at the top of the normal stride.
        assert.ok(alpha < 0.06)
        if (sole.y >= knight.position.y + 0.27) assert.equal(alpha, 0)
        raised++
      }
    }
  }
  assert.ok(down > 12 && raised > 7)
})
