import * as THREE from 'three/webgpu'
import { chain, section, vec, type Knot, type Influence, type XYZ } from './sculpt'
import type { SkinSurfaces } from './materials'
import { Joint, Rig, type Pose } from './rig'

interface Guide {
  sample(t: number): THREE.Vector3
  weight(t: number): Influence
}

const point = (p: Knot): XYZ => [p[0], p[1], p[2]]
const at = (path: Knot[], t: number) => vec(...point(section(path, t)))

// A membrane panel inherits up to two bones from either border. Both borders
// use the same skinning weights as the finger shafts, including in the fold.
function panel(batch: SkinSurfaces, side: number, a: Guide, b: Guide, bow: number, panelIndex: number) {
  const steps = bow ? 30 : 15,
    width = 24
  const p = vec()
  for (let i = 0; i <= steps; i++) {
    const f = i / steps
    for (let j = 0; j <= width; j++) {
      const u = j / width,
        bulge = Math.sin(Math.PI * u)
      const nick = panelIndex === 1 || panelIndex === 3 ? 0.036 * Math.max(0, 1 - Math.abs(u - 0.25) * 23) : 0
      const tension = bow ? Math.pow(bulge, 0.62) * (bow + nick + 0.003 * Math.sin(u * 19 + panelIndex)) : 0
      const t = f - tension * f ** 3.6
      p.lerpVectors(a.sample(t), b.sample(t), u)
      p.y += (0.3 * bulge + 0.037 * Math.sin(u * 9 * Math.PI)) * Math.sin(t * Math.PI)
      const shade = (0.69 + 0.35 * bulge) * (0.67 + 0.45 * f)
      const index = batch.web.vertex(p, a.weight(t), shade, panelIndex % 2 ? 1 - u : u, f, b.weight(t), u)
      if (i && j) {
        const prev = index - width - 1
        if (side === 1) batch.web.quad(prev - 1, prev, index, index - 1)
        else batch.web.quad(prev, prev - 1, index - 1, index)
      }
    }
  }
}

export class Wing {
  private readonly shoulder: Joint
  private readonly elbow: Joint
  private readonly wrist: Joint
  private readonly thumb: Joint
  private readonly hook: Joint
  private readonly fingers: Joint[][] = []
  private readonly fold = new Map<Joint, THREE.Quaternion>()
  private flex = 0

  constructor(
    private readonly side: number,
    rig: Rig,
    batch: SkinSurfaces,
  ) {
    const s = side,
      label = s > 0 ? 'Right wing ' : 'Left wing '
    const shoulder = (this.shoulder = rig.bone(label + 'shoulder', [0.79 * s, 0.27, -1.38], rig.body))
    const elbow = (this.elbow = rig.bone(label + 'elbow', [3.46 * s, 0.77, -0.28], shoulder))
    const wrist = (this.wrist = rig.bone(label + 'wrist', [6.36 * s, 1.24, -3.59], elbow))
    this.thumb = rig.bone(label + 'thumb', [6.35 * s, 1.29, -3.59], wrist)
    this.hook = rig.bone(label + 'thumb hook', [6.24 * s, 1.63, -4.1], this.thumb)

    const arm: Knot[] = [
      [0.59 * s, 0.29, -1.36, 0.53, 0.54],
      [1.39 * s, 0.42, -1.17, 0.53, 0.48],
      [2.34 * s, 0.64, -0.68, 0.34, 0.29],
      [3.24 * s, 0.75, -0.31, 0.25],
      [3.5 * s, 0.73, -0.22, 0.28],
    ]
    batch.skin.sweep(arm, t => [rig.body.slot, shoulder.slot, Math.min(1, t * 3)], { sides: 18, repeat: 1.5 })
    const forearm: Knot[] = [
      [3.33 * s, 0.74, -0.12, 0.25],
      [3.92 * s, 0.87, -0.83, 0.34, 0.32],
      [4.87 * s, 1.08, -1.98, 0.245, 0.21],
      [5.96 * s, 1.19, -3.23, 0.145],
      [6.36 * s, 1.24, -3.59, 0.21],
    ]
    batch.skin.sweep(forearm, elbow.slot, { sides: 16 })
    batch.plate.sweep(
      [
        [3.45 * s, 0.82, -0.25, 0.19],
        [3.37 * s, 0.88, 0.09, 0.128],
        [3.33 * s, 1.04, 0.49, 0.002],
      ],
      elbow.slot,
    )
    // Overlapping shoulder armour, swept up into the leading edge.
    for (let i = 0; i < 9; i++) {
      const path = i < 4 ? arm : forearm
      const t = i < 4 ? (i + 0.35) / 4 : (i - 4 + 0.35) / 5
      const [x, y, z, r] = section(path, t)
      const slot = i < 4 ? shoulder.slot : elbow.slot
      batch.plate.sweep(
        [
          [x, y + 0.28 * r, z, r * 0.78, r * 0.63],
          [x + s * r * 0.13, y + 0.8 * r, z + r * 0.31, r * 0.67, r * 0.44],
          [x + s * r * 0.4, y + r * 1.38, z + r * 1.48, 0.001],
        ],
        slot,
        {
          sides: 7,
          shade: (v, angle) => 0.45 + 0.8 * v + 0.16 * Math.cos(angle * 2),
        },
      )
    }
    batch.skin.oval([6.33 * s, 1.24, -3.48], [0.36, 0.266, 0.39], wrist.slot)
    batch.plate.sweep(
      [
        [6.37 * s, 1.24, -3.56, 0.206],
        [6.26 * s, 1.55, -3.9, 0.142],
        [6.24 * s, 1.63, -4.1, 0.095],
      ],
      this.thumb.slot,
    )
    batch.claw.sweep(
      [
        [6.24 * s, 1.63, -4.05, 0.115],
        [6.22 * s, 1.86, -4.21, 0.069],
        [6.22 * s, 2.16, -4.21, 0.001],
      ],
      this.hook.slot,
    )

    const shoulderQ = this.foldToward(shoulder, elbow.position, vec(1.47 * s, 1.56, 1.64))
    const elbowQ = this.foldToward(elbow, wrist.position, vec(0.48 * s, 3.03, -3.25), shoulderQ)
    this.fold.set(wrist, new THREE.Quaternion())

    const outlines: XYZ[][] = [
      [
        [7.82, 1.53, -4.12],
        [10.02, 1.46, -4.16],
        [12.23, 0.95, -3.16],
        [13.73, 0.28, -1.55],
      ],
      [
        [8.13, 1.17, -2.92],
        [9.85, 1.04, -1.3],
        [11.13, 0.62, 0.66],
        [11.78, 0.1, 2.58],
      ],
      [
        [7.12, 1.12, -2.31],
        [7.93, 0.86, -0.11],
        [8.43, 0.58, 2.68],
        [8.62, 0.03, 4.96],
      ],
      [
        [6.08, 1.03, -1.66],
        [5.62, 0.73, 0.65],
        [5.37, 0.53, 3.43],
        [5.02, -0.04, 5.59],
      ],
      [
        [5.29, 1.08, -1.72],
        [4.22, 0.82, 0.16],
        [3.26, 0.29, 2.46],
        [2.51, -0.04, 4.55],
      ],
    ]
    const guides: Guide[] = outlines.map((outline, i) => {
      const thickness = i ? 0.14 - 0.009 * i : 0.23
      const path: Knot[] = [[6.36 * s, 1.24, -3.59, thickness]]
      for (const [j, [x, y, z]] of outline.entries())
        path.push([s * x, y, z, thickness * [0.9, 0.7, 0.49, 0.03][j]])
      const finger: Joint[] = []
      const folded: Knot[] = [
        [2.6 * s, 4.93, -2.13, 0.1],
        [(3.13 - 0.24 * i) * s, 5.32 - 0.6 * i, 0.01, 0.1],
        [(3.27 - 0.3 * i) * s, 4.43 - i * 0.88, 2.34 - 0.31 * i, 0.1],
        [(3.03 - 0.27 * i) * s, 2.54 - i * 0.85, 4.22 - 0.43 * i, 0.1],
        [(2.62 - 0.21 * i) * s, 0.94 - i * 0.624, 5.29 - 0.5 * i, 0.1],
      ]
      let parent = wrist,
        parentQ = elbowQ
      for (let k = 0; k < 5; k++) {
        const joint = rig.bone(label + 'digit ' + (i + 1) + '.' + (k + 1), point(section(path, k / 5)), parent)
        const original = at(path, (k + 1) / 5).sub(joint.rest)
        const target = at(folded, (k + 1) / 5).sub(at(folded, k / 5))
        parentQ = this.foldToward(joint, original, target, parentQ)
        parent = joint
        finger.push(joint)
      }
      this.fingers.push(finger)
      const slots = finger.map(joint => joint.slot)
      const weight = (t: number) => chain(slots, t * 5 - 0.5)
      batch.skin.sweep(path, weight, { sides: 12, steps: 6, shade: t => 0.93 + 0.3 * t })
      for (const k of [1, 2, 3]) {
        const [x, y, z, r] = section(path, k / 5)
        batch.plate.oval([x, y, z], [r * 1.25, r * 1.23, r * 1.36], weight(k / 5), 0.97, [0, 0, 0], 8)
      }
      const tip = at(path, 1)
      const d = tip.clone().sub(at(path, 0.9)).normalize()
      const end = tip.clone().addScaledVector(d, 0.22)
      const start = tip.clone().addScaledVector(d, -0.35)
      batch.claw.sweep(
        [
          [start.x, start.y, start.z, thickness * 0.19],
          [tip.x, tip.y, tip.z, thickness * 0.11],
          [end.x, end.y - 0.06, end.z, 0.001],
        ],
        slots[4],
        { sides: 7 },
      )
      return { sample: (t: number) => at(path, t), weight }
    })

    // The last web runs along the ulna, then turns toward the hip.
    const hip: Knot = [0.34 * s, 0.18, 2.676, 0.1]
    const hipLine: Knot[] = [[3.46 * s, 0.77, -0.28, 0.1], [1.865 * s, 0.546, 1.119, 0.1], hip]
    const flank: Knot[] = [hipLine[0], [1.19 * s, 0.42, -1.13, 0.1], hip]
    const inner: Guide = {
      sample: t => (t < 0.5 ? at(forearm, 1 - 1.94 * t) : at(hipLine, 2 * t - 1)),
      weight: t => [elbow.slot, rig.body.slot, Math.min(1, Math.max(0, t * 2 - 1) * 1.36)],
    }
    guides.push(inner)
    for (let i = 0; i < 5; i++)
      panel(batch, s, guides[i], guides[i + 1], [0.19, 0.21, 0.163, 0.169, 0.136][i], i)
    panel(
      batch,
      s,
      {
        sample: t => inner.sample(t / 2 + 0.5),
        weight: t => inner.weight(t / 2 + 0.5),
      },
      {
        sample: t => at(flank, t),
        weight: t => [shoulder.slot, rig.body.slot, Math.min(1, t * 1.55)],
      },
      0,
      5,
    )
  }

  // Precompute the local rotations for a compact, backward-pointing resting fan.
  private foldToward(
    joint: Joint,
    original: THREE.Vector3,
    target: THREE.Vector3,
    parentQ = new THREE.Quaternion(),
  ) {
    const q = new THREE.Quaternion().setFromUnitVectors(original.clone().normalize(), target.normalize())
    this.fold.set(joint, parentQ.clone().invert().multiply(q))
    return q
  }

  update({ phase, ground, strength, bank, pitch, time, clearance = 22, wind = 0, speed, dt, reset }: Pose) {
    const s = this.side
    // Lead with the ulna. The wrist and trailing fingers feel pressure
    // progressively later and feather on recovery, especially in a bank.
    const flap = (offset: number) => {
      const angle = phase - offset
      return strength * (0.958 * Math.sin(angle) - 0.139 * Math.sin(2 * angle))
    }
    const rush = THREE.MathUtils.smoothstep(Math.abs(speed), 32, 111)
    const gust = 0.034 * wind * Math.sin(time * 5.1 + s * 0.7)
    const pressure = 0.08 * rush + gust - 0.105 * strength * Math.cos(phase - 0.7) - 0.075 * bank * s
    this.flex = reset ? pressure : THREE.MathUtils.damp(this.flex, pressure, 9, dt)
    const rest = 0.03 * Math.sin(time * 1.74)
    const skim = 1 - THREE.MathUtils.smoothstep(clearance, 3, 12)
    bank *= 1 - 0.82 * (1 - ground) * (1 - THREE.MathUtils.smoothstep(clearance, 2.8, 10))
    const shoulderRise = 0.115 + 0.564 * flap(0) + rest
    const guard = Math.max(0, 0.45 - shoulderRise - s * bank)
    this.shoulder.rotation.set(
      0.09 * flap(0.35) - 0.047 * rush,
      s * (0.14 * flap(0) - 0.113 * rush),
      s * (shoulderRise + guard * skim) - 0.14 * bank,
    )
    this.elbow.rotation.set(
      -0.13 * flap(0.3) + 0.27 * this.flex,
      s * (-0.11 * flap(1.35) - pitch * 0.035),
      s * (0.08 * flap(0.72) - 0.012 + 0.32 * this.flex),
    )
    this.wrist.rotation.set(
      0.12 * flap(1.3) + 0.44 * this.flex,
      s * (0.095 * flap(0.87) - 0.116 * rush),
      s * (-0.16 + 0.41 * flap(1.28) + rest + skim * 0.147 + 0.68 * this.flex),
    )
    for (const [i, finger] of this.fingers.entries()) {
      for (const [j, joint] of finger.entries()) {
        const movement = flap(1.05 + j * 0.16 + i * 0.19)
        const feather =
          this.flex * (0.1 + 0.057 * j) +
          (0.004 + 0.005 * rush) * Math.sin(time * 7.6 - j * 0.72 + i * 0.34 + s)
        joint.rotation.set(
          0.068 * movement + feather * 0.71 - 0.067 * skim * (i / 4) ** 2,
          -0.016 * s * flap(1.38),
          s * (0.044 * movement + 0.007 * Math.sin(time * 3 + i) + feather),
        )
      }
    }
    if (ground > 0) {
      for (const [joint, q] of this.fold) joint.quaternion.slerp(q, ground)
      const readjust =
        ground *
        (0.048 * Math.sin(time * 1.76) +
          0.074 * Math.sin(time * 3.47 + s) * Math.max(0, Math.cos(time * 0.69 + s)) ** 8)
      this.shoulder.rotateZ(s * readjust * 0.5)
      this.wrist.rotateX(readjust * 0.58)
    }
    this.thumb.rotation.x = 0.17 * flap(1.26) + ground * 0.18
    this.hook.rotation.x = 0.19 * flap(1.55) - ground * 0.32
  }
}
