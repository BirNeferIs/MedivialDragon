import * as T from 'three/webgpu'
import { noise, random, smooth, clamp, sites, type Heightfield } from '../land'
import type { FireSource } from '../effects-api'
import { Model, darkOak, iron, rope, surface } from '../life/model'
import { barrel } from '../life/props'

export const wells = [
  [0, 0],
  [-30, -8],
  [29, 9],
  [42, -23],
  [-54, 10],
] as const
const vents = [
  [-43, -22, 6.3, 5.5],
  [-28, 22, 4, 3.7],
  [29, -19, 4.6, 4.1],
  [50, 17, 5.3, 2.9],
] as const

// Oil follows the shallow depressions in the packed earth. A second channel
// drives roughness so the standing liquid reflects light and the dry rim does not.
function oilSurface() {
  const w = 512,
    h = 320,
    data = new Uint8Array(w * h * 4),
    mask = new Uint8Array(w * h * 4)
  const randomize = random(2167)
  const tar = new T.Color(0x130f16),
    dust = new T.Color(0x765237),
    dry = new T.Color(0x9c6d38),
    c = new T.Color()
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = (i / w - 0.5) * 118,
        z = (0.5 - j / h) * 73,
        k = (i + w * j) * 4
      const broad = noise(x * 0.105, z * 0.102)
      const grit = noise(0.49 * x, 0.62 * z)
      const micro = randomize() - 0.5
      let dist = 100
      for (const [px, pz] of wells) dist = Math.min(dist, Math.hypot(px - x, pz - z) / 4.6)
      for (const [px, pz, r] of vents)
        dist = Math.min(dist, Math.sqrt((px - x) ** 2 * 0.69 + (pz - z) ** 2 * 1.63) / r)
      const closest = dist + 0.41 * broad + 0.32 * grit + micro * 0.14
      const oil = 1 - smooth(0.56, 1.39, closest)
      const runnel = Math.abs(16 + z - 3 * Math.cos(0.21 * x) + broad * 4 + grit)
      const trace = smooth(2.15, 0, runnel) * smooth(54, 39, Math.abs(x))
      const damp = clamp(oil + trace * 0.83)
      const fade = 1 - smooth(0.86, 1, Math.max(Math.abs(x) / 59, Math.abs(z) / 36.5))
      const strength =
        clamp(0.14 + 0.57 * (1 - smooth(1.25, 2.75, closest)) + broad * 0.27 + 0.56 * damp + 0.19 * grit) * fade
      c.copy(dry)
        .lerp(dust, 0.61 + grit * 0.22)
        .lerp(tar, damp)
      c.multiplyScalar(0.94 + 0.18 * broad + 0.22 * grit + micro * 0.47)
      data[k] = Math.min(255, 255 * c.r)
      data[k + 1] = Math.min(255, 255 * c.g)
      data[k + 2] = Math.min(255, 255 * c.b)
      data[k + 3] = Math.round(strength * 255)
      mask[k] = mask[k + 1] = mask[k + 2] = Math.round(238 - 207 * smooth(0.26, 0.94, damp))
      mask[k + 3] = 255
    }
  const tex = (array: Uint8Array) => {
    const t = new T.DataTexture(array, w, h)
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    t.anisotropy = 4
    t.generateMipmaps = t.needsUpdate = true
    return t
  }
  return new T.MeshStandardMaterial({
    map: tex(data),
    roughnessMap: tex(mask),
    roughness: 1,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -3,
  })
}
/** Obstructions that survive the burning of the well head itself. */
export function blocksOilWorks(x: number, z: number, y: number) {
  for (const [cx, cz, h] of [sites.balaxani, sites.suraxani]) {
    if (Math.abs(x - cx) > 61 || Math.abs(z - cz) > 36 || Math.abs(y - h) > 1.85) continue
    for (const [u, v] of wells) {
      const dx = x - cx - u,
        dz = z - cz - v
      // Half a metre of clearance includes the knight's shoulders.
      if (Math.abs(dz + 4) < 0.51 && Math.abs(dx) < 3.43) return true
      if (Math.abs(dz + 2.1) < 0.87 && Math.abs(dx - (u > 0 ? -5 : 5)) < 1.79) return true
    }
  }
  return false
}

function works() {
  const m = new Model(),
    rand = random(8477)
  for (const [u, v] of wells) {
    const side = u > 0 ? -1 : 1
    const anchor = u + side * 5
    // Uneven oak drag rails, piled barrels and a low woven reed windbreak.
    for (const z of [v - 2.5, v - 1.7])
      m.beam([anchor - 1.4, 0.11, z], [anchor + 1.4, 0.11, z], 0.24, 0.22, darkOak)
    for (let i = 0; i < 3; i++) barrel(m, anchor + (i - 1) * 0.97, 0.21, v - 2.1, 0.92 + rand() * 0.26)
    for (let i = 0; i <= 3; i++) {
      const x = u - 3 + 2 * i
      const h = 1.46 + 0.54 * rand()
      m.beam([x, -0.08, v - 4], [x, h, v - 4], 0.15, 0.14, darkOak)
      m.ring([x, 1.26, v - 4], 0.11, 0.042, iron, 'y', 7)
    }
    for (let j = 0; j < 7; j++) {
      const y = 0.27 + j * 0.16
      const offset = ((j % 2) - 0.5) * 0.25
      m.tube(
        [
          [u - 3.1, y, v - 4 + offset],
          [u - 1.1, y - 0.065, v - 4 - offset],
          [u + 1.1, y + 0.07, v - 4 + offset],
          [u + 3.14, y, v - 4 - offset],
        ],
        0.078,
        j % 2 ? rope : 0x8b6038,
        4,
      )
    }
  }
  // Soot-darkened stone ring around each gas vent.
  for (const [x, z, r] of vents) {
    for (let j = 0; j < 28; j++) {
      const t = (j * Math.PI) / 14
      const u = x + Math.cos(t) * r * (1.03 + 0.14 * rand()),
        v = z + Math.sin(t) * r * (0.64 + 0.15 * rand())
      m.oval(
        [u, 0.09, v],
        [0.3 + 0.43 * rand(), 0.14 + 0.52 * rand(), 0.32 + 0.25 * rand()],
        j % 2 ? 0x49392e : 0x635444,
        7,
      )
    }
  }
  return m.geometry()
}

let base: T.MeshStandardMaterial | undefined, equipment: T.BufferGeometry | undefined
export class OilFields {
  readonly root = new T.Group()
  private groups: T.Group[] = []
  constructor(land: Heightfield, fires: FireSource[]) {
    const pad = new T.PlaneGeometry(118, 73).rotateX(-Math.PI / 2)
    for (const [x, z, y] of [sites.balaxani, sites.suraxani]) {
      const field = new T.Group()
      field.name = x === sites.balaxani[0] ? 'Balaxanı neft yatağı' : 'Suraxanı neft yatağı'
      field.position.set(x, y, z)
      const pits = new T.Mesh(pad, (base ??= oilSurface()))
      pits.position.y = 0.04
      pits.receiveShadow = true
      const workshed = new T.Mesh((equipment ??= works()), surface)
      workshed.castShadow = workshed.receiveShadow = true
      field.add(pits, workshed)
      this.groups.push(field)
      this.root.add(field)
      for (const [u, v, r, height] of vents) {
        const n = x + u,
          s = z + v
        fires.push({ pos: new T.Vector3(n, land.floor(n, s), s), height })
        for (const offset of [-1, 1]) {
          const dx = n + 0.44 * r * offset,
            dz = s + Math.sin(u) * 0.62 * offset
          fires.push({
            pos: new T.Vector3(dx, land.floor(dx, dz), dz),
            height: height * (offset < 0 ? 0.58 : 0.39),
          })
        }
      }
    }
  }
  update(eye: T.Vector3, q: number) {
    for (const field of this.groups) {
      const d = eye.distanceToSquared(field.position)
      field.visible = d < 1450 ** 2
      field.children[1].visible = d < (360 + 110 * q) ** 2
    }
  }
}
