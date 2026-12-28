import * as THREE from 'three/webgpu'
import { vec } from './sculpt'
import { profile } from './body'

const links = 23,
  braid = 5,
  radial = 5
const samples = links * braid

/** A local-space rope. The knight's hand and the moving horn ring are fixed
 * endpoints. Three corkscrewing bundles follow the solved centre line. */
export class Rein {
  readonly mesh: THREE.Mesh
  private readonly points = Array.from({ length: links + 1 }, () => vec())
  private readonly previous = this.points.map(() => vec())
  private readonly tangent = vec()
  private readonly across = vec()
  private readonly normal = vec()
  private readonly delta = vec()
  private readonly center = vec()
  private readonly position = new THREE.BufferAttribute(new Float32Array((samples + 1) * 3 * radial * 3), 3)
  private readonly normals = new THREE.BufferAttribute(new Float32Array(this.position.array.length), 3)
  private length = 0
  private lastStep = 0

  constructor(
    private readonly side: number,
    material: THREE.MeshStandardMaterial,
  ) {
    const geometry = new THREE.BufferGeometry()
    const indices: number[] = [],
      colors: number[] = []
    for (let k = 0; k <= samples; k++) {
      for (let strand = 0; strand < 3; strand++) {
        const shade = [0.76, 1, 1.24][strand]
        for (let j = 0; j < radial; j++) {
          colors.push(shade, shade, shade)
          if (k === 0) continue
          const base = (k * 3 + strand) * radial
          const a = base + j,
            b = base + ((j + 1) % radial)
          indices.push(a - radial * 3, b - radial * 3, a, b - radial * 3, b, a)
        }
      }
    }
    geometry.setIndex(indices)
    geometry.setAttribute('position', this.position.setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('normal', this.normals.setUsage(THREE.DynamicDrawUsage))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    geometry.boundingSphere = new THREE.Sphere(vec(0, 1.5, -3.5), 5)
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.name = 'Braided rein ' + side
  }

  reset() {
    this.length = 0
    this.lastStep = 0
  }

  update(
    dt: number,
    time: number,
    speed: number,
    bank: number,
    hand: THREE.Vector3,
    ring: THREE.Vector3,
    neck?: readonly THREE.Vector3[],
    wind = 0,
  ) {
    const s = this.side
    const distance = hand.distanceTo(ring)
    const slack = 0.056 + 0.044 * THREE.MathUtils.clamp(s * bank, -1, 1)
    const target = distance * (1 + slack)
    if (!this.length) {
      this.length = target
      for (let i = 0; i <= links; i++) {
        const point = this.points[i].lerpVectors(hand, ring, i / links)
        point.x += s * 0.24 * Math.sin((Math.PI * i) / links)
        this.previous[i].copy(point)
      }
    }
    this.length = THREE.MathUtils.damp(this.length, target, 8, dt)
    this.points[0].copy(hand)
    this.points[links].copy(ring)
    const steps = Math.ceil(Math.min(dt, 0.055) * 120)
    const step = steps ? Math.min(dt, 0.055) / steps : 0
    for (let k = 0; k < steps; k++) {
      const drag = Math.exp(-step * 7) * Math.min(2.25, step / (this.lastStep || step))
      this.lastStep = step
      for (let i = 1; i < links; i++) {
        const p = this.points[i]
        this.delta.subVectors(p, this.previous[i]).multiplyScalar(drag)
        this.previous[i].copy(p)
        p.add(this.delta)
        p.y -= 10 * step ** 2
        p.x += (s * 1.7 - bank * 5 + Math.sin(time * 17 + i * 0.33) * (speed * 0.047 + wind * 3.6)) * step ** 2
        p.z += speed * 0.025 * step ** 2
      }
      for (let pass = 0; pass < 6; pass++) {
        for (let i = 0; i < links; i++) {
          const a = this.points[i],
            b = this.points[i + 1]
          this.delta.subVectors(b, a)
          const w = i === 0 || i === links - 1 ? 1 : 0.5
          this.delta.multiplyScalar(w * (1 - this.length / links / Math.max(this.delta.length(), 0.0001)))
          if (i) a.add(this.delta)
          if (i < links - 1) b.sub(this.delta)
        }
      }
      // The rope can slide over the neck but cannot pass through it.
      for (let i = 1; i < links; i++) {
        const p = this.points[i]
        let centreX = 0
        let usedZ = p.z
        let y = Number.NaN
        if (neck && p.z < neck[0].z) {
          let j = 0
          while (j < neck.length - 2 && p.z < neck[j + 1].z) j++
          const a = neck[j],
            b = neck[j + 1]
          const fraction = THREE.MathUtils.clamp((a.z - p.z) / Math.max(0.01, a.z - b.z), 0, 1)
          centreX = a.x + (b.x - a.x) * fraction
          y = a.y + (b.y - a.y) * fraction
          usedZ = -1.97 - 0.462 * (j + fraction)
        }
        const [, restY, , width, height] = profile(usedZ)
        const normalized = THREE.MathUtils.clamp(
          (p.y - (Number.isFinite(y) ? y : restY)) / (height + 0.12),
          0,
          1,
        )
        const rim = (width + 0.11) * Math.sqrt(1 - normalized * normalized)
        p.x = centreX + s * Math.max(s * (p.x - centreX), rim)
      }
    }
    this.draw()
  }

  private draw() {
    this.across.set(1, 0, 0)
    for (let i = 0; i <= samples; i++) {
      const k = Math.min(links - 1, Math.floor(i / braid)),
        t = i / braid - k
      const p = this.center.lerpVectors(this.points[k], this.points[k + 1], t)
      this.tangent.subVectors(this.points[k + 1], this.points[k]).normalize()
      this.normal.crossVectors(this.tangent, this.across).normalize()
      this.across.crossVectors(this.normal, this.tangent).normalize()
      for (let strand = 0; strand < 3; strand++) {
        const a = Math.PI * 2 * (strand / 3 + i / 6)
        const x = 0.018 * Math.cos(a),
          y = 0.018 * Math.sin(a)
        for (let j = 0; j < radial; j++) {
          const index = (3 * i + strand) * radial + j
          const angle = (Math.PI * 2 * j) / radial
          const dx = Math.cos(angle),
            dy = Math.sin(angle)
          this.delta.copy(this.across).multiplyScalar(dx).addScaledVector(this.normal, dy)
          this.normals.setXYZ(index, this.delta.x, this.delta.y, this.delta.z)
          this.delta
            .multiplyScalar(0.019)
            .add(p)
            .addScaledVector(this.across, x)
            .addScaledVector(this.normal, y)
          this.position.setXYZ(index, this.delta.x, this.delta.y, this.delta.z)
        }
      }
    }
    this.position.needsUpdate = this.normals.needsUpdate = true
  }
}
