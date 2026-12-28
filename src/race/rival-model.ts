import * as T from 'three/webgpu'
import type { Dragon } from '../dragon'
import { Rig } from '../dragon/rig'
import { ScatteringMaterial } from '../dragon/scattering'
import { chain, section, sides, Surface, vec, type Influence, type Knot } from '../dragon/sculpt'
import type { Racer } from './course'
import { wing } from './rival-wing'

const palettes = [
  { name: 'Kəhrəba', hide: 0x8d4131, web: 0xff952a, horn: 0xffde80 },
  { name: 'Zümrüd', hide: 0x1e5c61, web: 0x1ad393, horn: 0xbdffe4 },
  { name: 'Bənövşə', hide: 0x503466, web: 0xac67ff, horn: 0xffbfed },
]

// Vertex colours let the web, keratin and hide occupy a single skinned batch.
export class Hide extends Surface {
  private readonly shades: number[] = []
  private readonly membraneMask: number[] = []
  readonly tint = new T.Color()
  membrane = false
  override vertex(p: T.Vector3, skin: Influence, shade = 1, u = 0, v = 0, other: Influence = 0, blend = 0) {
    const c = this.tint
    this.shades.push(c.r * shade, c.g * shade, c.b * shade)
    this.membraneMask.push(this.membrane ? 1 : 0)
    return this.membrane
      ? super.vertex(p, skin, 1, 0.06 + 0.88 * u, 0.03 + 0.92 * v, other, blend)
      : super.vertex(p, skin, 1, 0.23 + 0.54 * u, 0.28 + 0.45 * Math.sin(v * 1.45) ** 2, other, blend)
  }
  override build() {
    const g = super.build()
    g.setAttribute('color', new T.Float32BufferAttribute(this.shades, 3))
    g.setAttribute('membrane', new T.Float32BufferAttribute(this.membraneMask, 1))
    return g
  }
}

const back: Knot[] = [
  [0, 1.2, -5.9, 0.46],
  [0, 1.11, -4.8, 0.44],
  [0, 0.9, -3.6, 0.55],
  [0, 0.38, -2.5, 0.71],
  [0, 0.06, -1.38, 1.05, 1.12],
  [0, -0.11, 0, 1.04, 1.2],
  [0, -0.08, 1.4, 0.87],
  [0, 0.07, 2.65, 0.63],
  [0, -0.04, 4.2, 0.46],
  [0, -0.31, 6.1, 0.33],
  [0, -0.48, 8, 0.23],
  [0, -0.38, 9.9, 0.14],
  [0, 0.23, 11.9, 0.01],
]

function head(shell: Hide, slot: number, jaw: number, i: number) {
  const colors = palettes[i]
  shell.tint.setHex(colors.hide)
  shell.sweep(
    [
      [0, 1.2, -5.44, 0.45],
      [0, 1.22, -6.05, 0.79, 0.66],
      [0, 1.19, -6.65, 0.65, 0.45],
      [0, 1.04, -7.29, 0.47, 0.27],
      [0, 1.09, -7.71, 0.42, 0.24],
      [0, 1.04, -7.89, 0.26, 0.11],
    ],
    slot,
    { sides: 12, steps: 2 },
  )
  shell.sweep(
    [
      [0, 0.92, -5.96, 0.57, 0.32],
      [0, 0.72, -6.72, 0.49, 0.14],
      [0, 0.66, -7.55, 0.39, 0.13],
      [0, 0.68, -7.78, 0.27, 0.04],
    ],
    jaw,
    { sides: 10, steps: 2 },
  )
  shell.tint.setHex(0x481f28)
  shell.oval([0, 0.81, -7.08], [0.39, 0.085, 0.65], jaw, 0.7, [-0.09, 0, 0], 8)
  for (const s of sides) {
    shell.tint.setHex(0xffebc3)
    for (let k = 0; k < 6; k++) {
      const x = s * (0.427 - k * 0.016),
        z = -6.89 - 0.145 * k
      shell.sweep(
        [
          [x, 0.93, z, 0.066],
          [0.95 * x, k === 3 ? 0.6 : 0.72, z + 0.031, 0.002],
        ],
        slot,
        { sides: 5, steps: 1 },
      )
    }
    shell.tint.setHex(colors.horn)
    const spread = [1.34, 0.82, 1.54][i],
      lift = [0.83, 1.54, 0.71][i]
    shell.sweep(
      [
        [0.35 * s, 1.48, -6.39, 0.26],
        [0.76 * s, 1.74, -5.89, 0.25],
        [spread * 0.78 * s, 1.75 + lift * 0.48, -5.28, 0.15],
        [spread * s, 1.8 + lift, -4.59 - 0.34 * i, 0.002],
      ],
      slot,
      { sides: 8, steps: 3, shade: f => 0.24 + f },
    )
    shell.sweep(
      [
        [0.55 * s, 1.13, -6.52, 0.19],
        [0.91 * s, 1.08, -5.97, 0.17],
        [1.39 * s, 1.32, -5.27, 0.002],
      ],
      slot,
      { sides: 6, steps: 2, shade: f => 0.17 + f },
    )
    shell.tint.setHex(0x241a25)
    shell.oval([0.62 * s, 1.32, -6.53], [0.13, 0.17, 0.31], slot, 1, [-0.23, s * 0.34, 0], 7)
    shell.oval([0.29 * s, 1.27, -7.61], [0.09, 0.045, 0.13], slot, 1, [0.11, 0, -0.34 * s], 6)
    shell.tint.setHex(colors.horn)
    shell.oval([0.68 * s, 1.34, -6.56], [0.091, 0.086, 0.19], slot, 4, [-0.23, s * 0.34, 0], 7)
    shell.tint.setHex(colors.web)
    shell.sweep(
      [
        [0.38 * s, 1.35, -6.9, 0.088],
        [0.64 * s, 1.51, -6.53, 0.14, 0.096],
        [0.78 * s, 1.62, -6.3, 0.095],
        [1.01 * s, 1.83, -5.99, 0.002],
      ],
      slot,
      { sides: 7, steps: 2, shade: f => 0.19 + f },
    )
  }
}

function limbs(shell: Hide, s: number, i: number) {
  const colors = palettes[i]
  for (const z of [-1.31, 1.56]) {
    shell.tint.setHex(colors.hide)
    shell.sweep(
      [
        [0.7 * s, 0.02, z, 0.5],
        [1.18 * s, -0.74, z + 0.21, 0.44],
        [1.2 * s, -1.16, z + 0.74, 0.21],
        [1.12 * s, -1.07, z + 1.57, 0.17],
        [1.04 * s, -1.31, z + 1.81, 0.21],
      ],
      0,
      { sides: 8, steps: 2 },
    )
    shell.tint.setHex(colors.horn)
    for (let j = -1; j < 2; j++) {
      const x = 1.04 + 0.15 * j
      shell.sweep(
        [
          [s * x, -1.27, z + 1.73, 0.09],
          [s * x, -1.48, z + 1.91, 0.085],
          [s * (x + j * 0.05), -1.76, z + 1.82, 0.003],
        ],
        0,
        { sides: 5, steps: 1, shade: f => 0.26 + f },
      )
    }
  }
}

export function makeRival(i: number, player: Dragon) {
  const colors = palettes[i]
  const rig = new Rig()
  const shell = new Hide()
  const joints = (name: string, heights: number[], start: number, step: number) => {
    let parent = rig.body
    return heights.map((h, j) => {
      parent = rig.bone(name + (j + 1), [0, h, start + j * step], parent)
      return parent
    })
  }
  const neck = joints('Neck ', [0.24, 0.67, 1, 1.18], -2, -1.1)
  const skull = neck[neck.length - 1]
  const jaw = rig.bone('Jaw', [0, 0.89, -6.05], skull)
  const tail = joints('Tail ', [0, 0, -0.1, -0.27, -0.41, -0.48, -0.4, -0.18], 2, 1.24)
  const n = [0, ...neck.map(b => b.slot)],
    t = [0, ...tail.map(b => b.slot)]
  const weight = (z: number) => (z < 0 ? chain(n, (-z - 2) / 1.1 + 0.5) : chain(t, (z - 2) / 1.24 + 0.5))
  shell.tint.setHex(colors.hide)
  shell.sweep(back, (_, p) => weight(p.z), {
    sides: 14,
    steps: 3,
    shade: (f, a) => 0.94 + 0.22 * Math.sin(a) + 0.11 * Math.cos(a * 6) + 0.13 * Math.cos(f * Math.PI * 36),
  })
  for (let j = 0; j < 25; j++) {
    const [, y, z, w, h] = section(back, 0.048 + j * 0.037)
    const k = (0.23 + Math.min(0.63, h)) * (0.89 + 0.14 * Math.sin(j * 3.4))
    const lift = [0.77, 1.2, 0.92][i] * k
    shell.tint.setHex(colors.horn)
    shell.sweep(
      [
        [0, y + h - k * 0.19, z, k * 0.26],
        [0, y + h + lift * 0.34, z + k * 0.28, k * 0.175],
        [0, y + h + lift, z + k * (1.16 - i * 0.15), 0.003],
      ],
      weight(z),
      { steps: 1, sides: 6, shade: u => 0.13 + 1.58 * u },
    )
    if (j < 16) {
      shell.tint.setHex(colors.web)
      for (const s of sides) {
        shell.sweep(
          [
            [s * w * 0.46, y + h * 0.65, z - 0.16, k * 0.28, k * 0.19],
            [s * w * 0.64, y + h * 0.79, z + 0.12, k * 0.24, k * 0.16],
            [s * w * 0.81, y + h * 0.96, z + 0.53, 0.003],
          ],
          weight(z),
          { steps: 1, sides: 5, shade: u => 0.14 + u * 0.71 },
        )
      }
    }
  }
  head(shell, skull.slot, jaw.slot, i)
  for (const s of sides) {
    limbs(shell, s, i)
    const width = [0.96, 1.31, 0.72][i]
    shell.tint.setHex(colors.web)
    shell.sweep(
      [
        [0, -0.37, 9.75, 0.13],
        [0.31 * s, -0.13, 10.56, 0.35, 0.11],
        [0.66 * width * s, 0.08, 11.23, 0.26, 0.073],
        [width * s, 0.68, 12.1 + i * 0.27, 0.002],
      ],
      (_, p) => weight(p.z),
      { sides: 7, steps: 2, shade: u => 0.29 + u * 1.73 },
    )
  }
  const wings = sides.map(s => wing(rig, shell, s, colors, i))

  const membrane = player.root.getObjectByName('Drake web') as
    | T.Mesh<T.BufferGeometry, ScatteringMaterial>
    | undefined
  const material = new ScatteringMaterial('rival', {
    side: T.DoubleSide,
    roughness: 0.57,
    metalness: 0.16,
    transparent: true,
    map: membrane?.material.map ?? null,
    normalMap: membrane?.material.normalMap ?? null,
    emissiveMap: membrane?.material.emissiveMap ?? null,
    emissive: colors.web,
    emissiveIntensity: membrane ? 0.25 : 0.025,
  })
  const mesh = new T.SkinnedMesh(shell.build(), material)
  mesh.name = colors.name
  mesh.add(rig.body)
  mesh.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(rig.bones), new T.Matrix4())
  mesh.boundingSphere = new T.Sphere(vec(), 16)
  mesh.scale.setScalar([0.84, 0.8, 0.89][i])
  // The scene warm-up compiles both the main pass and nearby casters.
  mesh.castShadow = mesh.receiveShadow = true
  function animate(time: number, r: Racer, phase: number) {
    rig.body.position.y = 0.22 * Math.cos(phase - 0.58)
    jaw.rotation.x = -0.052 - 0.044 * Math.sin(time * 2.37 + i) - 0.04 * Math.max(0, Math.cos(phase))
    for (const flap of wings) flap(time, r, phase)
    for (let j = 0; j < neck.length; j++) {
      neck[j].rotation.set(0.027 * Math.sin(phase + j * 0.35), 0.13 * r.bank, -0.18 * r.bank)
    }
    for (let j = 0; j < tail.length; j++) {
      tail[j].rotation.set(
        0.043 * Math.cos(phase - j * 0.66),
        0.067 * Math.sin(2.1 * time + i - 0.63 * j) - 0.17 * r.bank,
        0.055 * r.bank,
      )
    }
  }
  return { mesh, animate, phase: i * 2.09 + 0.38, pitch: 0 }
}
