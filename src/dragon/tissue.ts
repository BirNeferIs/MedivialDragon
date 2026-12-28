import { BufferAttribute, BufferGeometry, MathUtils, Mesh } from 'three/webgpu'
import type { Pose } from './rig'
import { vec } from './sculpt'

const { smoothstep, damp } = MathUtils

type Displace = (x: number, y: number, z: number, u: number, v: number, out: ReturnType<typeof vec>) => void
/** Prebake relative shapes. Only a handful of scalar pressures change per frame.
 * The renderer blends them before skinning, on both WebGL2 and WebGPU. */
function shape(mesh: Mesh, name: string, move: Displace, normals = false) {
  const g = mesh.geometry
  const { position, normal, uv } = g.attributes
  const p = new BufferAttribute(new Float32Array(position.count * 3), 3)
  p.name = name
  const delta = vec()
  for (let i = 0; i < position.count; i++) {
    move(position.getX(i), position.getY(i), position.getZ(i), uv.getX(i), uv.getY(i), delta)
    p.setXYZ(i, delta.x, delta.y, delta.z)
  }
  g.morphTargetsRelative = true
  const positions = (g.morphAttributes.position ??= [])
  positions.push(p)
  if (normals) {
    const bent = new BufferGeometry()
    const coords = position.clone()
    for (let i = 0; i < p.array.length; i++) coords.array[i] += p.array[i]
    bent.setAttribute('position', coords)
    bent.setIndex(g.index)
    bent.computeVertexNormals()
    const n = bent.attributes.normal as BufferAttribute
    for (let i = 0; i < n.array.length; i++) n.array[i] -= normal.array[i]
    const offsets = (g.morphAttributes.normal ??= [])
    offsets.push(n)
    bent.dispose()
  }
}

export class Tissue {
  private pressure = 0
  private flutter = 0
  private muscle = 0

  constructor(
    private readonly web: Mesh,
    private readonly ribs: Mesh[],
  ) {
    for (const mesh of ribs) {
      // Near the saddle only the lower ribs move. Cinches and feet remain seated.
      shape(mesh, 'Inhale', (x, y, z, _u, _v, d) => {
        const torso = smoothstep(z, -2.52, -1.43) * (1 - smoothstep(z, 0.09, 1.71))
        const radius =
          (1 - smoothstep(Math.abs(x), 1.06, 1.49)) *
          (1 - smoothstep(y, 0.6, 1.08)) *
          smoothstep(y, -1.45, -1.16)
        const w = radius * torso
        d.set(x * 0.089 * w, (y - 0.2) * 0.077 * w, -0.012 * w)
      })
      shape(mesh, 'Downstroke', (x, y, z, _u, _v, d) => {
        const span = Math.abs(x)
        const centreY = 0.23 + 0.188 * (span - 0.6)
        const centreZ = -1.45 + 0.395 * (span - 0.6)
        const muscle =
          smoothstep(span, 0.82, 1.42) *
          (1 - smoothstep(span, 2, 3.36)) *
          (1 - smoothstep(Math.abs(z - centreZ), 0.52, 0.91)) *
          (1 - smoothstep(Math.abs(y - centreY), 0.54, 0.86))
        d.set(-0.018 * x * muscle, 0.238 * (y - centreY) * muscle, 0.206 * (z - centreZ) * muscle)
      })
      mesh.updateMorphTargets()
    }
    // Each panel is pinned to both finger shafts and the wrist. Two quadrature
    // modes describe a travelling ripple, with greater motion at the free edge.
    shape(
      web,
      'Camber',
      (x, _y, _z, u, v, d) => {
        const envelope =
          Math.sin(Math.PI * u) ** 2 * smoothstep(v, 0, 0.65) * smoothstep(Math.abs(x), 0.74, 2.83)
        d.set(0, envelope * 0.36, -envelope * 0.047)
      },
      true,
    )
    for (const [name, fn] of [
      ['Sine', Math.sin],
      ['Cosine', Math.cos],
    ] as const) {
      shape(
        web,
        name,
        (x, _y, z, u, v, d) => {
          const w = Math.sin(Math.PI * u) ** 2 * v ** 1.88 * smoothstep(Math.abs(x), 1.24, 3.58)
          const lift = 0.139 * w * fn(z * 2.88 + Math.abs(x) * 0.89 + x * 0.217)
          d.set(0, lift, lift * 0.31)
        },
        true,
      )
    }
    web.updateMorphTargets()
  }

  update(p: Pose, inhale: number) {
    const { ground, phase, strength, wind = 0, dt, speed, time, reset } = p
    const speedRatio = smoothstep(Math.abs(speed), 5, 112)
    const load = (1 - ground) * (0.41 * speedRatio + 0.175 * wind) - 0.8 * strength * Math.cos(phase - 0.33)
    const flex = (1 - ground) * (0.07 + 0.71 * speedRatio + 0.19 * wind) + 0.193 * strength
    const push = strength * (0.5 - 0.5 * Math.cos(phase + 0.35)) + 0.13 * speedRatio * (1 - ground)
    this.pressure = reset ? load : damp(this.pressure, load, 13, dt)
    this.flutter = reset ? flex : damp(this.flutter, flex, 9, dt)
    this.muscle = reset ? push : damp(this.muscle, push, 16, dt)
    // Integrated frequency prevents a speed change from jumping cloth phase.
    this.ripple = reset ? time * 10 : this.ripple + dt * (10 + 21 * speedRatio + 6 * wind)
    const weights = this.web.morphTargetInfluences!
    weights[0] = this.pressure
    weights[1] = this.flutter * Math.cos(this.ripple)
    weights[2] = -this.flutter * Math.sin(this.ripple)
    for (const mesh of this.ribs) {
      const influences = mesh.morphTargetInfluences!
      influences[0] = inhale
      influences[1] = this.muscle
    }
  }
  private ripple = 0
}

export function hem(mesh: Mesh) {
  for (const [name, fn] of [
    ['Sine', Math.sin],
    ['Cosine', Math.cos],
  ] as const) {
    shape(
      mesh,
      name,
      (x, y, _z, _u, _v, d) => {
        const f = smoothstep(-y, 0, 0.74)
        const wave = f * fn(x * 8.6 + y * 10.3)
        d.set(0.019 * wave, 0.064 * wave, 0.057 * wave)
      },
      true,
    )
  }
  mesh.updateMorphTargets()
}
