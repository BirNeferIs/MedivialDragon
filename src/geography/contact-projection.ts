import * as T from 'three/webgpu'
import { attribute, cameraPosition, positionWorld, smoothstep, uniform, vec3 } from 'three/tsl'
import { clamp, HALF, STEP, type Heightfield } from '../land'

const stride = 11
const cell = (v: number) => Math.floor((v + HALF) / STEP) * STEP - HALF

// The local coordinates are measured in penumbra widths. A point, a line
// segment and a stone's unit sphere all use the same rounded falloff.
function material(range: ReturnType<typeof uniform<'float'>>) {
  const m = new T.MeshBasicNodeMaterial({
    color: 0,
    fog: false,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  const p = attribute('contactPoint', 'vec3')
  const shape = attribute('contactShape', 'vec3')
  const strength = attribute('contactStrength', 'vec2')
  const d = p
    .abs()
    .sub(vec3(shape.x, 0, shape.y))
    .max(0)
    .length()
    .sub(shape.z)
    .clamp()
  const far = cameraPosition.sub(positionWorld).length().div(range.mul(strength.y))
  // Pure attenuation has no night-time colour floor. Never darken the
  // waterline, even in a trough between waves, or paint into the distance.
  m.opacityNode = d
    .oneMinus()
    .pow2()
    .mul(strength.x)
    .mul(smoothstep(0.64, 1, far).oneMinus())
    .mul(smoothstep(0.21, 0.61, positionWorld.y))
  return m
}

/** One draw. Keep the surveyed vertices resident. Each update replaces only
 * the short moving tail (feet, wheels) and indices of in-range contacts. */
export class ContactProjection {
  readonly range = uniform(1)
  readonly mesh = new T.Mesh(new T.BufferGeometry(), material(this.range))
  private readonly frame = new T.Matrix4()
  private readonly p = new T.Vector3()
  private readonly half = new T.Vector3()
  private opacity = 0
  reach = 1
  private data: number[] | Float32Array = []
  private vertices!: T.InterleavedBuffer
  private ids!: T.BufferAttribute
  private readonly runs: number[] = []
  private cursor = 0
  private changed = false
  private moving = 0
  private used = 0
  count = 0

  constructor(private readonly land: Heightfield) {
    this.mesh.name = 'Təmas kölgələri'
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    // After the translucent market lane and oil stains.
    this.mesh.renderOrder = 1
  }

  private point(x: number, y: number, z: number) {
    const p = this.p.set(x, y, z).applyMatrix4(this.frame)
    const a = this.data
    let i = this.count++ * stride
    a[i++] = x
    a[i++] = y
    a[i++] = z
    a[i++] = p.x
    a[i++] = p.y
    a[i++] = p.z
    a[i++] = this.half.x
    a[i++] = this.half.y
    a[i++] = this.half.z
    a[i++] = this.opacity
    a[i] = this.reach
  }

  private axes(x: number, z: number, rx: number, rz: number, yaw: number) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    this.frame.set(
      c / rx,
      0,
      -s / rx,
      (-c * x + s * z) / rx,
      0,
      0,
      0,
      0,
      s / rz,
      0,
      c / rz,
      (-s * x - c * z) / rz,
      0,
      0,
      0,
      1,
    )
  }

  // Tight clipping matters near a boot, where a whole 6.25 m terrain cell
  // would otherwise redraw almost the entire screen for each contact.
  private terrain(x: number, z: number, rx: number, rz: number) {
    for (let a = cell(x - rx); a < x + rx; a += STEP) {
      for (let b = cell(z - rz); b < z + rz; b += STEP) {
        const right = Math.min(a + STEP, x + rx)
        const min = Math.max(b, z - rz),
          max = Math.min(b + STEP, z + rz)
        // Split on the very same diagonal as Heightfield.ground. Each piece
        // has two vertical edges, one of which may shrink to a point.
        const diagonal = a + b + STEP
        let u = Math.max(a, x - rx)
        if (u === a && right === a + STEP && min === b && max === b + STEP) {
          this.tile(a, right, min, max, min, max)
          continue
        }
        while (u < right) {
          const v = Math.min(
            right,
            u < diagonal - max ? diagonal - max : u < diagonal - min ? diagonal - min : right,
          )
          const leftZ = clamp(diagonal - u, min, max),
            rightZ = clamp(diagonal - v, min, max)
          if (leftZ > min) this.tile(u, v, min, leftZ, min, rightZ)
          if (rightZ < max) this.tile(u, v, leftZ, max, rightZ, max)
          u = v
        }
      }
    }
  }

  private tile(u: number, v: number, a: number, b: number, c: number, d: number) {
    const { ground } = this.land
    const ya = ground(u, a),
      yb = ground(u, b),
      yc = ground(v, c),
      yd = ground(v, d)
    if (Math.max(ya, yb, yc, yd) <= 0.21) return
    this.point(u, ya, a)
    this.point(u, yb, b)
    this.point(v, yd, d)
    this.point(v, yc, c)
  }

  // Evaluate the actual 3-D distance in the stone's tilted, non-uniformly
  // scaled frame. The uphill and downhill rims need not be symmetric.
  rock(matrix: T.Matrix4) {
    const m = matrix.elements
    this.frame.copy(matrix).invert()
    this.frame.premultiply(scale)
    this.half.set(0, 0, 0.91 / feather)
    this.opacity = 0.29
    const x = m[12],
      z = m[14]
    const w = rim * Math.hypot(m[0], m[4], m[8]),
      d = rim * Math.hypot(m[2], m[6], m[10])
    // A tilted outcrop can cover many cells. Store each intersected terrain
    // cell just once. The exterior fragments have exactly zero coverage.
    for (let a = cell(x - w); a < x + w; a += STEP) {
      for (let b = cell(z - d); b < z + d; b += STEP) {
        this.tile(a, a + STEP, b, b + STEP, b, b + STEP)
      }
    }
  }

  oval(x: number, z: number, rx: number, rz: number, yaw: number, alpha: number, core = 0, y?: number) {
    if (alpha < 0.002) return
    this.opacity = alpha
    this.half.set(0, 0, core / (1 - core))
    this.axes(x, z, rx * (1 - core), rz * (1 - core), yaw)
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const w = Math.hypot(c * rx, s * rz),
      d = Math.hypot(c * rz, s * rx)
    if (y === undefined) this.terrain(x, z, w, d)
    else {
      this.point(x - w, y, z - d)
      this.point(x - w, y, z + d)
      this.point(x + w, y, z + d)
      this.point(x + w, y, z - d)
    }
  }

  // A ribbon lies only on the exterior side of a surveyed edge. Taper at
  // the ends instead of bleeding around a jamb into the doorway.
  wall(
    x: number,
    y: number | undefined,
    z: number,
    yaw: number,
    length: number,
    width: number,
    alpha: number,
    cornerA = false,
    cornerB = false,
  ) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const u = (c * length) / 2,
      v = (-s * length) / 2
    this.opacity = alpha
    // At a corner two trapezoids meet on the angle bisector. Their
    // penumbrae join without a brighter notch or a double-dark overlap.
    const left = cornerA ? 0 : Math.min(width, length / 2)
    const right = cornerB ? 0 : Math.min(width, length / 2)
    const shift = (left - right) / 2
    this.axes(x + c * shift, z - s * shift, width, width, yaw)
    this.half.set((length - left - right) / (2 * width), 0, 0)
    if (y === undefined) {
      this.terrain(x, z, Math.abs(u) + Math.abs(s) * width, Math.abs(v) + Math.abs(c) * width)
      return
    }
    this.point(x - u, y, z - v)
    const a = cornerA ? width : 0,
      b = cornerB ? width : 0
    this.point(x - u + s * width - c * a, y, z - v + c * width + s * a)
    this.point(x + u + s * width + c * b, y, z + v + c * width - s * b)
    this.point(x + u, y, z + v)
  }

  // Leave an actual gap in the ring in front of stairs and portals.
  ring(x: number, y: number, z: number, radius: number, width: number, opening = 0, angle = 0) {
    const sweep = 2 * (Math.PI - opening)
    const steps = Math.ceil(5 * sweep)
    const outer = (radius + width) / Math.cos(sweep / (2 * steps))
    this.half.set(0, 0, radius / width)
    this.axes(x, z, width, width, 0)
    for (let i = 0; i < steps; i++) {
      const a = angle + opening + (sweep * i) / steps,
        b = a + sweep / steps
      this.opacity = opening && i === 0 ? 0 : 0.24
      this.point(x + Math.sin(a) * radius, y, z + Math.cos(a) * radius)
      this.point(x + Math.sin(a) * outer, y, z + Math.cos(a) * outer)
      this.opacity = opening && i === steps - 1 ? 0 : 0.24
      this.point(x + Math.sin(b) * outer, y, z + Math.cos(b) * outer)
      this.point(x + Math.sin(b) * radius, y, z + Math.cos(b) * radius)
    }
  }

  seal() {
    this.moving = this.count
    const capacity = this.count + 4096
    const buffer = new Float32Array(capacity * stride)
    buffer.set(this.data)
    this.data = buffer
    this.vertices = new T.InterleavedBuffer(buffer, stride)
    const g = this.mesh.geometry
    g.setAttribute('position', new T.InterleavedBufferAttribute(this.vertices, 3, 0))
    g.setAttribute('contactPoint', new T.InterleavedBufferAttribute(this.vertices, 3, 3))
    g.setAttribute('contactShape', new T.InterleavedBufferAttribute(this.vertices, 3, 6))
    g.setAttribute('contactStrength', new T.InterleavedBufferAttribute(this.vertices, 2, 9))
    this.ids = new T.BufferAttribute(new Uint32Array((capacity / 4) * 6), 1)
    g.setIndex(this.ids)
    g.setDrawRange(0, 0)
  }

  begin(range: number) {
    this.range.value = range
    this.cursor = this.used = 0
    this.changed = false
    this.count = this.moving
  }

  include(first: number, end: number) {
    // Camera motion or a collapse can change the set of spans. Moving a
    // foot inside a cell only changes vertices, so reuse the index buffer.
    const i = this.cursor
    this.cursor += 2
    if (!this.changed && this.runs[i] === first && this.runs[i + 1] === end) {
      this.used += ((end - first) / 4) * 6
      return
    }
    this.changed = true
    this.runs[i] = first
    this.runs[i + 1] = end
    const indices = this.ids.array
    for (let i = first; i < end; i += 4) {
      indices[this.used++] = i
      indices[this.used++] = i + 1
      indices[this.used++] = i + 3
      indices[this.used++] = i + 1
      indices[this.used++] = i + 2
      indices[this.used++] = i + 3
    }
  }

  end() {
    if (this.count > this.moving) {
      const end = Math.min(this.vertices.count, this.count)
      this.include(this.moving, end)
      this.vertices.clearUpdateRanges()
      this.vertices.addUpdateRange(this.moving * stride, (end - this.moving) * stride)
      this.vertices.needsUpdate = true
    }
    this.runs.length = this.cursor
    this.mesh.geometry.setDrawRange(0, this.used)
    this.mesh.visible = this.used > 0
    if (!this.used || !this.changed) return
    this.ids.clearUpdateRanges()
    this.ids.addUpdateRange(0, this.used)
    this.ids.needsUpdate = true
  }
}

const feather = 0.75,
  rim = 0.91 + feather
const scale = new T.Matrix4().makeScale(1 / feather, 1 / feather, 1 / feather)
