import * as T from 'three/webgpu'
import { Sprites } from '../effects/sprites'
import { clamp, random, smooth } from '../land'
import type { Collapse, Combustible } from './fracture'

const capacity = 816
const rand = random(904902)
const seeds = Float32Array.from({ length: 96 }, rand)
const color = new T.Color()
const o = new T.Object3D()

type Flake = {
  x: number
  y: number
  z: number
  age: number
  life: number
  width: number
  hot: boolean
  phase: number
  shade: number
}

function ashGeometry() {
  // Bent paper-thin flakes catch the air, alternating a wide silhouette
  // and a hairline as they tumble.
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        -0.8, 0.4, 0, -0.48, -0.87, 0.05, 0.14, 0.08, 0.51, 0.48, 1.31, 0.04, 0.99, -0.37, -0.19, 0.26, -1.19,
        0.05,
      ],
      3,
    ),
  )
  g.setIndex([0, 1, 2, 0, 2, 3, 3, 2, 4, 4, 2, 5, 5, 2, 1])
  return g
}

export class Ash {
  private readonly flakes: Flake[] = []
  private readonly mesh = new T.InstancedMesh(
    ashGeometry(),
    new T.MeshBasicMaterial({ side: T.DoubleSide }),
    capacity,
  )
  private readonly smoke = new Sprites('smoke', 368)
  readonly root = new T.Group()

  constructor() {
    this.mesh.name = 'Kül ləçəkləri'
    this.mesh.setColorAt(0, color)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.smoke.object.name = 'Dağıntı tüstüsü'
    this.root.add(this.mesh, this.smoke.object)
    this.clear()
  }

  clear() {
    this.flakes.length = 0
    this.mesh.visible = this.smoke.object.visible = false
  }

  emit(b: Combustible, collapse: Collapse | null, point: T.Vector3, count: number) {
    for (let i = 0; i < count && this.flakes.length < capacity; i++) {
      const timber = collapse?.timber
      const p = timber?.length ? timber[Math.floor(timber.length * rand())].position : null
      this.flakes.push({
        x: (p ? b.x + p.x : point.x) + (rand() - 0.5) * 1.14,
        y: (p ? b.y + Math.max(0.45, p.y) : point.y) + rand() * 0.53,
        z: (p ? b.z + p.z : point.z) + (rand() - 0.5) * 1.14,
        age: 0,
        life: 1.63 + rand() * 3.25,
        width: 0.045 + rand() * 0.125,
        hot: rand() < 0.44,
        phase: rand() * Math.PI * 2,
        shade: 0.021 + rand() * 0.26,
      })
    }
  }

  plume(point: T.Vector3, age: number, heat: number, scale: number) {
    for (let i = 0; i < 19; i++) {
      const phase = seeds[i] * Math.PI * 2
      const u = (age * (0.16 + seeds[19 + i] * 0.066) + i * 0.618) % 1
      const x = point.x + scale * (Math.cos(phase) * 0.61 + Math.sin(phase + u * 4) * u * 1.54)
      const y = point.y + scale * (u * 5.43 + seeds[i + 38] * u * 3.47)
      const z = point.z + scale * (Math.sin(phase) * 0.63 + u * u * 6.01 + u * 1.71)
      const d = scale * (0.74 + u * 3.88)
      const shade = 0.054 + 0.13 * u + 0.077 * seeds[i + 57]
      const alpha = heat * 0.49 * smooth(0, 0.09, u) * (1 - u * u)
      this.smoke.push(x, y, z, d, d * 1.28, phase + u * 1.41, shade, shade * 0.94, shade * 0.89, alpha)
    }
  }

  flush(dt: number) {
    this.smoke.flush()
    let write = 0
    for (const p of this.flakes) {
      p.age += dt
      if (p.age >= p.life) continue
      const u = p.age / p.life
      const a = p.phase + p.age * 4.3
      const swing = (1 + Math.cos(p.phase)) * 0.68 + 0.9
      o.position.set(
        p.x + swing * Math.sin(a * 0.59) * u * 2.3,
        p.y + p.age * (5.57 + Math.sin(p.phase) * 2.19) - 0.64 * p.age * p.age + Math.cos(a) * u * 0.35,
        p.z + u * (6 + p.life * 2.4) + Math.sin(a * 0.9) * u * 1.62,
      )
      o.rotation.set(a * 1.65, a * 0.97, a * 0.63)
      o.scale.setScalar(p.width * (1 - smooth(0.66, 1, u)))
      o.updateMatrix()
      this.mesh.setMatrixAt(write, o.matrix)
      const hot = p.hot ? (1 - clamp(u * 1.83)) ** 2 : 0
      color.setRGB(p.shade + hot * 4.37, p.shade * 0.96 + hot * 0.58, p.shade * 0.93 + hot * 0.035)
      this.mesh.setColorAt(write, color)
      this.flakes[write++] = p
    }
    this.mesh.count = this.flakes.length = write
    this.mesh.visible = write > 0
    if (write > 0) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true
  }
}
