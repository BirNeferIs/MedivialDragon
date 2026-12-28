import assert from 'node:assert/strict'
import test from 'node:test'
import {
  Box3,
  CatmullRomCurve3,
  InstancedMesh,
  LOD,
  Matrix4,
  Mesh,
  MeshStandardNodeMaterial,
  PerspectiveCamera,
  Raycaster,
  SkinnedMesh,
  Triangle,
  Vector2,
  Vector3,
} from 'three/webgpu'
import { basin, eyeHeight, stair } from '../src/architecture/interior'
import { Chase } from '../src/chase'
import { Dragon } from '../src/dragon'
import { Collision, Flight, mapCamera, windSpeed, type Building } from '../src/flight'
import { Outcrops } from '../src/geography/outcrops'
import { quarters } from '../src/geography/plots'
import { onStreet, promenades } from '../src/geography/streets'
import { wells } from '../src/geography/oil'
import {
  HALF,
  RES,
  STEP,
  Heightfield,
  arches,
  coastline,
  geographicPosition,
  sites,
  type Site,
} from '../src/land'
import { Realm } from '../src/realm'
import { Terrain } from '../src/terrain'

const land = new Heightfield()
const terrain = new Terrain(land)
const collision = new Collision(land, new Outcrops(terrain.rocks, land))
const realm = new Realm(collision)
terrain.root.updateMatrixWorld()
realm.root.updateMatrixWorld()

function shell(b: Building) {
  const lod = realm.structures.get(b)!.getObjectByName('architecture-lod')
  assert.ok(lod instanceof LOD)
  const result = lod.levels[0].object.getObjectByName(b.kind + '-shell')
  assert.ok(result instanceof Mesh)
  return result
}

test('Paving follows both terrain triangles across every approach and keeps the centre clear of rocks', t => {
  const mesh = terrain.root.getObjectByName('Saraydan sahilə · daş yollar')
  assert.ok(mesh instanceof Mesh)
  const position = mesh.geometry.getAttribute('position'),
    indices = mesh.geometry.getIndex()!
  const p = new Vector3(),
    v = new Vector3()
  let checked = 0
  for (let i = 0; i < indices.count; i += 3) {
    p.set(0, 0, 0)
    for (let j = 0; j < 3; j++) p.add(v.fromBufferAttribute(position, indices.getX(i + j)))
    p.divideScalar(3)
    assert.ok(Math.abs(p.y - land.ground(p.x, p.z) - 0.029) < 0.001)
  }
  for (const path of promenades) {
    const curve = new CatmullRomCurve3(path.map(([x, z, w]) => new Vector3(x, w, z)))
    for (const { x, z } of curve.getPoints(Math.ceil(curve.getLength() * 2))) {
      assert.ok(onStreet(x, z, 0.3))
      assert.ok(Math.abs(collision.surface(x, z) - land.ground(x, z)) < 0.001)
      checked++
    }
  }
  assert.ok(checked > 2000)
  t.diagnostic(indices.count / 3 + ' road triangles, ' + checked + ' route positions')
})

test('All cypresses and garden borders are rooted, with collision on the trunk at every road', t => {
  const trees = realm.root.getObjectByName('Saray yolu · sərvlər')
  const edges = realm.root.getObjectByName('Bağların kənarındakı otlar')
  assert.ok(trees instanceof InstancedMesh && edges instanceof InstancedMesh)
  const m = new Matrix4(),
    p = new Vector3()
  for (const mesh of [trees, edges]) {
    assert.ok(mesh.count > 0 && mesh.count <= mesh.instanceMatrix.count)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m)
      p.setFromMatrixPosition(m)
      assert.ok(Math.abs(p.y - land.ground(p.x, p.z)) < 0.001)
      if (mesh === trees) {
        const top = collision.at(p.x, p.z)
        assert.ok(Math.abs(top - p.y - 9.5 * m.getMaxScaleOnAxis()) < 0.001)
        assert.ok(!onStreet(p.x, p.z, 0), 'cypress on paving ' + p.toArray())
      }
    }
  }
  t.diagnostic(trees.count + ' cypresses and ' + edges.count + ' garden tufts')
})

test('Each village uses all five façade patterns and reuses the same geometry on the next site', () => {
  const recipes = new Set<string>()
  for (const q of quarters) {
    const houses = collision.rooms.filter(
      b => b.kind === 'house' && Math.abs(b.x - q.x) < 75 && Math.abs(b.z - q.z) < 70,
    )
    const ids = houses.map(b => shell(b).geometry.uuid)
    assert.equal(new Set(ids).size, 5)
    for (const id of ids) recipes.add(id)
    for (const b of houses) {
      const ray = new Raycaster(new Vector3(0, 1.68, 8), new Vector3(0, 0, -1), 0, 7.1)
      const model = shell(b)
      ray.ray.origin.add(new Vector3(b.x, b.y, b.z))
      assert.equal(ray.intersectObject(model, false).length, 0)
    }
  }
  assert.equal(recipes.size, 5)
})

test('Caspian and mainland connectivity follow the terrain diagonals and the offline coastline', t => {
  // Selected unchanged Natural Earth vertices from the two polylines used by
  // tools/relief.py. Do not use its hand-drawn bay or spit as independent data.
  for (const [lon, lat] of [
    [49.51075, 40.68793],
    [49.70411, 40.58808],
    [49.91424, 40.5843],
    [50.07252, 40.55695],
    [50.24855, 40.48119],
    [50.3506, 40.38589],
    [50.22999, 40.34276],
    [50.0936, 40.35151],
    [49.96372, 40.34479],
    [49.57716, 40.21674],
    [50.38844, 40.40168],
    [50.33863, 40.47687],
    [50.39527, 40.4204],
  ]) {
    const { x, z } = geographicPosition(lon, lat)
    assert.ok(Math.abs(coastline(x, z)) < STEP, `coast anchor ${lon},${lat}`)
  }
  const width = RES + 1
  const index = (x: number, z: number) => Math.round((z + HALF) / STEP) * width + Math.round((x + HALF) / STEP)
  const region = new Uint8Array(land.data.length)
  const queue = new Int32Array(region.length)
  const edges = [-1, 1, -width, width, 1 - width, width - 1]
  function flood(x: number, z: number, id: number) {
    const first = index(x, z)
    assert.equal(region[first], 0)
    queue[0] = first
    region[first] = id
    const dry = land.data[first] > 0
    let count = 1
    for (let i = 0; i < count; i++) {
      const a = queue[i]
      for (const offset of edges) {
        const b = a + offset
        if (b < 0 || b >= region.length || region[b] || Math.abs((a % width) - (b % width)) > 1) continue
        const sameRegion = dry ? land.data[b] > 0 : land.data[b] <= 0
        if (!sameRegion) continue
        queue[count++] = b
        region[b] = id
      }
    }
    return count
  }
  assert.ok(flood(HALF, 0, 1) > 250000)
  assert.ok(flood(-HALF, 0, 2) > 125000)
  const island = flood(1710, 0, 3)
  assert.ok(island > 1500 && island < 2000)
  for (const [name, [x, z]] of Object.entries(sites)) {
    const expected = name === 'sea' ? 1 : ['masazir', 'boyukshor', 'bridge'].includes(name) ? 0 : 2
    assert.equal(region[index(x, z)], expected, name)
  }
  for (const site of ['masazir', 'boyukshor', 'bridge'] as const) {
    const [x, z] = sites[site]
    assert.ok(flood(x, z, 4) > 500, site)
  }

  // Treat inland lakes as part of the coastal silhouette. The reference is
  // the game's baked signed distance field, not a modern survey of the sea.
  let intersection = 0,
    union = 0,
    worst = 0
  for (let i = 0; i < region.length; i++) {
    const distance = coastline((i % width) * STEP - HALF, Math.floor(i / width) * STEP - HALF)
    const dry = region[i] !== 1
    const baked = distance > 0
    if (dry && baked) intersection++
    if (dry || baked) union++
    if (dry !== baked) worst = Math.max(worst, Math.abs(distance))
  }
  t.diagnostic(
    `Coastal footprint: ${intersection}/${union} grid points in common, largest local deviation ${worst} m`,
  )
  assert.ok(intersection / union > 0.98 && worst <= 9 * STEP)
})

test('Atlas ascent from every fast travel approach clears actual terrain, cliffs and active structures', () => {
  const f = new Flight(collision)
  const mouse = new Vector2()
  const camera = new PerspectiveCamera()
  const chase = new Chase()
  for (const site of Object.keys(sites) as Site[]) {
    f.jumpTo(site)
    const { x, y, z } = f.pos
    assert.ok(y > collision.at(x, z, y) + 2.5, site)
    for (const rider of [true, false]) {
      f.rider = rider
      camera.aspect = rider ? 0.56 : 1.78
      chase.update(camera, f, 0, mouse, 150, false, false)
      const eye = camera.position
      assert.ok(eye.y > collision.at(eye.x, eye.z, eye.y) + 1, site)
      assert.ok(mapCamera(eye, 0, collision).distanceTo(eye) < 0.001, site)
      for (let step = 1; step <= 120; step++) {
        const next = mapCamera(eye, step / 120, collision)
        assert.ok(next.y > collision.at(next.x, next.z, next.y) + 1, site)
        if (step === 120) assert.ok(next.equals(new Vector3(0, 6000, 0)), site)
      }
    }
  }
})

test('Every rock, grass tuft, salt cluster and mud pool reaches terrain; exposed rock faces support the player', t => {
  const matrix = new Matrix4(),
    p = new Vector3(),
    face = new Triangle(),
    normal = new Vector3()
  let checks = 0
  for (const mesh of [
    terrain.rocks,
    terrain.root.getObjectByName('Çəmən topaları'),
    terrain.root.getObjectByName('Duz layları'),
    terrain.root.getObjectByName('Palçıq gözcükləri'),
  ]) {
    assert.ok(mesh instanceof InstancedMesh && mesh.count > 0)
    const pos = mesh.geometry.getAttribute('position')
    const index = mesh.geometry.getIndex()
    const vertex = (out: Vector3, i: number) =>
      out.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(matrix)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix)
      matrix.premultiply(mesh.matrixWorld)
      assert.ok(matrix.determinant() > 0)
      let grounded = false
      for (let j = 0; j < pos.count; j++) {
        p.fromBufferAttribute(pos, j).applyMatrix4(matrix)
        if (p.y <= land.ground(p.x, p.z)) {
          grounded = true
          break
        }
      }
      assert.ok(grounded, `${mesh.name} #${i} floats`)
      if (mesh !== terrain.rocks) continue
      for (let j = 0; j < (index?.count ?? pos.count); j += 3) {
        vertex(face.a, j)
        vertex(face.b, j + 1)
        vertex(face.c, j + 2)
        if (face.getNormal(normal).y <= 0) continue
        face.getMidpoint(p)
        if (p.y <= land.floor(p.x, p.z) + 0.25) continue
        // An overlapping stone can legitimately give a higher contact.
        assert.ok(collision.surface(p.x, p.z) >= p.y - 1e-4, `unsupported rock #${i} at ${p.toArray()}`)
        checks++
      }
    }
    t.diagnostic(`${mesh.name} × ${mesh.count}`)
  }
  t.diagnostic(`${checks} exposed rock face centroids`)
  assert.ok(checks > 40000)
})

test('All four real court walls stop a low tailwind pass between frames', () => {
  const boost = new Set(['KeyW', 'ShiftLeft'])
  assert.equal(collision.perches.length, 4)
  for (const b of collision.perches) {
    const start = new Vector3(b.x + 6, b.y + 3, b.z - 18.5)
    const wall = new Raycaster(start, new Vector3(0, 0, 1), 0, 3).intersectObject(shell(b), false)[0]
    assert.ok(wall, b.site)
    for (const hz of [20, 30, 60, 144]) {
      const f = new Flight(collision)
      f.pos.copy(start)
      f.yaw = Math.PI
      f.speed = windSpeed(false, Math.PI, 1)
      for (let n = 0; n < hz / 4; n++) {
        f.tick(1 / hz, boost, 0, 0, 1)
        assert.ok(f.pos.z < wall.point.z && f.pos.y === start.y, `${b.site} at ${hz} Hz`)
      }
    }
  }
})

test('Village fixtures and every instanced olive trunk share the surveyed ground', t => {
  const p = new Vector3(),
    matrix = new Matrix4()
  let lots = 0
  for (const [i, village] of quarters.entries()) {
    const group = realm.root.getObjectByName('Kənd meydanı ' + (i + 1))!
    const goods = group.getObjectByName('Karvan bazarı'),
      trees = group.getObjectByName('Zeytun bağı')
    assert.ok(goods instanceof Mesh && trees instanceof InstancedMesh)
    const pos = goods.geometry.getAttribute('position')
    let tree = 0
    for (const { x, z, y, w, d, type } of village.lots) {
      assert.ok(collision.at(x, z) > y && Math.abs(land.ground(x, z) - y) < 1e-4)
      if (type === 'tree') {
        trees.getMatrixAt(tree++, matrix)
        p.setFromMatrixPosition(matrix.premultiply(trees.matrixWorld))
        assert.ok(p.distanceTo(new Vector3(x, y, z)) < 0.001)
      }
      // Goods are batched. Find an actual base vertex within each individual
      // footprint, including the tree planters and the rugs lifted 1 cm.
      let base = Infinity
      for (let j = 0; j < pos.count; j++) {
        p.fromBufferAttribute(pos, j).applyMatrix4(goods.matrixWorld)
        if (Math.abs(x - p.x) > w || Math.abs(z - p.z) > d) continue
        base = Math.min(base, p.y - land.ground(p.x, p.z))
      }
      assert.ok(base <= 0.02 && base > -0.5, `${type} at ${x},${z} has base offset ${base}`)
      lots++
    }
    assert.equal(tree, trees.count)
  }
  t.diagnostic(`${lots} lots`)
})

test('Live oil wells block the rider at the stone rim, leaving permanent fences and barrels after destruction', () => {
  const forward = new Set(['KeyW'])
  for (const [cx, cz, y] of [sites.balaxani, sites.suraxani]) {
    const works = realm.root.getObjectByName(
      cx === sites.balaxani[0] ? 'Balaxanı neft yatağı' : 'Suraxanı neft yatağı',
    )!
    const probe = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 2.2)
    for (const [u, v] of wells) {
      const x = cx + u,
        z = cz + v
      const well = realm.life.actors.find(
        a => a.kind === 'well' && a.root.position.x === x && a.root.position.z === z,
      )!
      assert.equal(well.root.position.y, land.ground(x, z))
      const f = new Flight(collision)
      f.foot = f.rider = f.grounded = true
      f.pos.set(x, y, z + 3.15)
      const wall = new Raycaster(
        new Vector3(x, y + 0.91, f.pos.z),
        new Vector3(0, 0, -1),
        0,
        2,
      ).intersectObject(well.root)[0]
      assert.ok(wall)
      for (let i = 0; i < 30; i++) f.tick(1 / 30, forward, 0, 0)
      assert.ok(f.pos.z > wall.point.z && f.pos.z < wall.point.z + 0.6)
      try {
        well.dead = true
        for (let i = 0; i < 60; i++) f.tick(1 / 30, forward, 0, 0)
        assert.ok(f.pos.z < z - 3 && f.pos.z > z - 4)
        // Check all four windbreak posts and the three barrels independently
        // of the destructible well. A low hit on the oil decal is insufficient.
        const side = u > 0 ? -5 : 5
        const furniture = [
          ...[-3, -1, 1, 3].map(dx => [x + dx, z - 4]),
          ...[-0.97, 0, 0.97].map(dx => [x + side + dx, z - 2.1]),
        ]
        for (const [px, pz] of furniture) {
          probe.ray.origin.set(px, y + 3, pz)
          assert.ok(probe.intersectObject(works).length > 0)
          assert.ok(collision.blocksFoot(px, pz, y))
        }
      } finally {
        well.dead = false
      }
    }
  }
  for (const a of realm.life.actors.filter(a => ['torch', 'ballista', 'sign'].includes(a.kind))) {
    const { x, y, z } = a.root.position
    assert.ok(collision.blocksFoot(x, z, y), a.kind)
    assert.ok(!collision.blocksFoot(x, z, y + 10), a.kind)
  }
})

function checkExit(b: Building, eye: Vector3, exit: number) {
  const stone = shell(b),
    ray = new Raycaster()
  let previous = eye
  for (let i = 0; i <= 48; i++) {
    const p = mapCamera(eye, (exit * i) / 48, collision)
    const distance = previous.distanceTo(p)
    assert.ok(distance < 0.95, `${b.kind} atlas camera jumped ${distance} m from ${previous.toArray()}`)
    if (distance > 1e-7) {
      ray.set(previous, p.clone().sub(previous).normalize())
      ray.far = distance
      assert.equal(ray.intersectObject(stone, false).length, 0, `${b.kind} shell crossed at ${p.toArray()}`)
    }
    previous = p
  }
  // An exit out from under the roof has to be genuinely open above the camera.
  ray.set(previous, new Vector3(0, 1, 0))
  ray.far = 50
  assert.equal(ray.intersectObject(stone, false).length, 0, b.kind)
  assert.ok(mapCamera(eye, 1, collision).equals(new Vector3(0, 6000, 0)))
}

test('Atlas camera clears the temple from high corners, four altar axes and both gate jambs', () => {
  const b = collision.list.find(b => b.kind === 'temple')!
  for (const [x, y, z] of [
    [2.91, 4.4, 2.92],
    [-2.8, 6.2, -2.9],
    [2.95, 2.44, 3.1],
    [0, 6.2, 2.94],
  ]) {
    // The moulding projects into the nominal 3 m opening at these corners.
    assert.ok(collision.at(b.x + x, b.z + z, b.y + y) > b.y + y, `embedded temple camera at ${x},${y},${z}`)
  }
  for (const [x, y, z] of [
    [0, 6.2, 2.77],
    [2.71, 4.4, 2.74],
    [-2.61, 6.2, -2.74],
    [-2.75, 6, 2.63],
    [2.77, 6.2, -2.6],
    [2.55, 2.96, 3.1],
    [3.32, 2.47, 24],
    [-3.32, 2.47, 26],
  ]) {
    const eye = new Vector3(b.x + x, b.y + y, b.z + z)
    assert.ok(Number.isFinite(collision.ceiling(eye.x, eye.z, eye.y)))
    checkExit(b, eye, 0.166)
  }
})

test('The cave landing surface follows the crown and both irregular flanks while preserving the lower passage', () => {
  const cave = realm.root.children.find(group => group.position.equals(realm.lair))!
  const rocks = cave.children.find(o => o instanceof InstancedMesh)
  const altar = cave.getObjectByName('Ancient altar')
  assert.ok(rocks instanceof InstancedMesh && altar instanceof Mesh)
  const [cx, cz, h] = sites.lair
  const ray = new Raycaster()
  ray.ray.direction.set(0, -1, 0)
  for (const [x, z] of [
    [0, 0],
    [0, 9],
    [-30, 0],
    [32.425, 6.703],
    [20, 0],
    [-8, -8],
    [10, 10],
    [33, 5],
    [-24, 4],
  ]) {
    ray.ray.origin.set(cx + x, h + 70, cz + z)
    const hit = ray.intersectObject(rocks, false)[0]
    assert.ok(hit)
    assert.ok(Math.abs(collision.at(cx + x, cz + z) - hit.point.y) < 1e-4, `cave roof at ${x},${z}`)
  }
  for (const x of [0, 4.1, 8.5, 9.5]) {
    ray.ray.origin.set(cx + x, h + 9, cz)
    const hit = ray.intersectObject(altar, false)[0]
    assert.ok(hit)
    assert.ok(Math.abs(collision.at(cx + x, cz, h + 4) - hit.point.y) < 1e-4, `altar at ${x}`)
  }
})

test('All six underground routes have open camera paths and reseal their own terrain tiles on collapse', () => {
  const chunks = terrain.root.children.filter(
    (o): o is Mesh => o instanceof Mesh && o.name.startsWith('Barxan '),
  )
  const originals = chunks.map(tile => tile.material)
  terrain.bindOpenings(collision.list)
  const opened = chunks.map(tile => tile.material)
  const affected = new Set<Mesh>()
  assert.equal(collision.cisterns.length, 6)
  for (const b of collision.cisterns) {
    const f = new Flight(collision)
    assert.ok(f.visitCistern(b))
    const keys = new Set(['KeyW', 'ShiftLeft'])
    for (let i = 0; i < 40; i++) f.tick(0.05, keys, 0, 0)
    assert.ok(Math.abs(f.pos.y - b.y - basin) < 1e-4)
    const z = f.pos.z - b.z
    assert.ok(z >= stair.stop && z < stair.stop + 0.51)
    const eye = new Vector3(b.x, b.y + eyeHeight(z), f.pos.z)
    checkExit(b, eye, 0.16)
    realm.breakStructure(b)
    try {
      terrain.update(1, 2, eye)
      let count = 0
      for (const [i, tile] of chunks.entries()) {
        const { min, max } = tile.geometry.boundingBox!
        // The material binding includes the retaining stones and tiles
        // tangent to the outer edge of the seven-metre forecourt.
        const belongs = min.x <= b.x + 5.1 && max.x >= b.x - 5.1 && min.z <= b.z + 7 && max.z >= b.z - 7
        if (belongs) {
          count++
          assert.ok(!affected.has(tile))
          affected.add(tile)
          const material = opened[i]
          assert.ok(material instanceof MeshStandardNodeMaterial && material.maskNode)
          assert.ok(originals[i] !== material)
        }
        assert.ok(tile.material === (belongs ? originals[i] : opened[i]), `${b.x},${b.z}: ${tile.name}`)
      }
      assert.ok(count > 0)
      assert.equal(collision.at(eye.x, eye.z, eye.y), b.y)
      assert.ok(!f.visitCistern(b))
    } finally {
      realm.breakStructure(b, false)
      terrain.update(2, 2, eye)
    }
  }
  assert.ok(affected.size > collision.cisterns.length, 'exercise a stairwell spanning two chunks')
  for (const [i, tile] of chunks.entries()) assert.ok(tile.material === opened[i], tile.name)
})

test('The posed dragons fit the tested clearance under all five arches at tailwind speed', t => {
  const dragon = new Dragon()
  const boost = new Set(['KeyW', 'ShiftLeft'])
  const [x, z] = sites.bridge
  const vertex = new Vector3()
  // topology.test.ts intersects the full 30 m × 20 m corridor with every
  // bridge triangle at every LOD. Check the deformed model against that box.
  for (const ice of [true, false]) {
    const f = new Flight(collision)
    f.pos.set(x, 20, z - 98)
    f.yaw = Math.PI
    f.ice = ice
    const bounds = new Box3()
    let poses = 0
    for (let i = 0; i < 125 && f.pos.z < z + 32; i++) {
      f.tick(1 / 60, boost, 0, 0, 1)
      dragon.root.position.copy(f.pos)
      dragon.root.rotation.set(f.pitch, f.yaw, f.bank, 'YXZ')
      dragon.update(1 / 60, {
        time: i / 60,
        ice,
        rider: false,
        bank: f.bank,
        pitch: f.pitch,
        speed: f.speed,
        grounded: false,
        breathing: false,
        attack: 0,
        shot: 0,
        walking: false,
        wind: 1,
        clearance: f.pos.y - collision.at(f.pos.x, f.pos.z, f.pos.y),
      })
      if (Math.abs(f.pos.z - z) > 18 || i % 4) continue
      assert.ok(f.speed > 80)
      poses++
      dragon.root.updateMatrixWorld(true)
      for (const mesh of dragon.root.children) {
        if (!(mesh instanceof SkinnedMesh) || !mesh.visible) continue
        const pos = mesh.geometry.getAttribute('position')
        for (let j = 0; j < pos.count; j++) {
          mesh.getVertexPosition(j, vertex).applyMatrix4(mesh.matrixWorld)
          bounds.expandByPoint(vertex)
        }
      }
    }
    assert.ok(poses >= 4 && f.pos.z > z + 20)
    assert.ok(bounds.max.x - bounds.min.x > 20 && bounds.min.x > x - 15 && bounds.max.x < x + 15)
    assert.ok(bounds.min.y > 10 && bounds.max.y < 30)
    for (const center of arches) {
      for (const dx of [bounds.min.x - x, 0, bounds.max.x - x]) {
        assert.ok(collision.at(center + dx, z, bounds.max.y) < bounds.min.y)
      }
    }
    t.diagnostic(
      `${ice ? 'Glacies' : 'Ignis'}: ${poses} poses, ${(bounds.max.x - bounds.min.x).toFixed(2)} m lateral extent`,
    )
  }
})

test('The seven patrols keep their rotated hulls off the seabed through a full sailing cycle', t => {
  const fleet = realm.life.actors.filter(a => a.kind === 'ship')
  assert.equal(fleet.length, 7)
  const far = new Vector3(0, 1100, 0),
    p = new Vector3()
  let clearance = Infinity
  // The slowest ship takes 2π × 126 / (4.75 - 0.48) < 186 seconds.
  // Sample a conservative rectangle below the keel in each moving frame.
  for (let step = 0; step < 760; step++) {
    realm.life.update(0.25, step / 4, far, true, () => assert.fail('hidden player attacked'))
    for (const { root } of fleet) {
      root.updateMatrix()
      for (const dx of [-5, 0, 5])
        for (const dz of [-16, -8, 0, 8, 16]) {
          p.set(dx, -1.4, dz).applyMatrix4(root.matrix)
          clearance = Math.min(clearance, p.y - collision.surface(p.x, p.z))
        }
    }
  }
  t.diagnostic(`Minimum sampled keel clearance: ${clearance.toFixed(2)} m`)
  assert.ok(clearance > 2)
})

test('Every house and the inn allow foot access with all world props and cliffs enabled', () => {
  const forward = new Set(['KeyW']),
    reverse = new Set(['KeyS'])
  assert.equal(collision.rooms.length, 31)
  const inspected = new Set<string>()
  for (const b of collision.rooms) {
    const f = new Flight(collision),
      house = b.kind === 'house'
    assert.ok(f.visitOnFoot(b))
    const frames = house ? 44 : 58
    for (let i = 0; i < frames; i++) f.tick(0.05, forward, 0, 0)
    assert.ok(Math.abs(f.pos.y - b.y - (house ? 0.13 : 0.21)) < 1e-4)
    assert.ok(f.pos.z - b.z < (house ? -0.9 : 13))
    assert.equal(collision.interior(f.pos.x, f.pos.z, f.pos.y), b)
    assert.ok(!f.dismount())
    if (!inspected.has(b.kind)) {
      checkExit(b, f.pos.clone().add(new Vector3(0, 1.65, 0)), 0.19)
      inspected.add(b.kind)
    }
    for (let i = 0; i < frames; i++) f.tick(0.05, reverse, 0, 0)
    assert.ok(f.dismount())
  }
})
