import * as THREE from 'three/webgpu'
import { sides, vec, type Knot, type Surface, type XYZ } from './sculpt'
import type { SkinSurfaces } from './materials'
import { Rig, type Joint } from './rig'
import { sculptJaws } from './jaws'

// Local tangent space for a paired facial feature. Rings meet at common
// edges so a slit pupil or a recessed nostril stays flush from every angle.
function aperture(side: number, bone: number, origin: XYZ, axis: XYZ, tilt: number, taper: number) {
  const n = vec(...axis).normalize()
  const along = vec(-side * n.z, 0, side * n.x).normalize()
  const up = vec().crossVectors(n, along).multiplyScalar(-side)
  const centre = vec(...origin)
  const point = (x: number, y: number, z: number) =>
    centre
      .clone()
      .addScaledVector(along, x)
      .addScaledVector(up, y + tilt * x)
      .addScaledVector(n, z)
  const rings = (surface: Surface, ...profiles: [number, number, number, number][]) => {
    const count = 24
    for (const [i, [rx, ry, depth, shade]] of profiles.entries()) {
      const base = surface.count
      for (let j = 0; j < count; j++) {
        const a = (side * Math.PI * 2 * j) / count
        const c = Math.cos(a),
          s = Math.sin(a)
        const x = rx * c
        const y = ry * s * (1 - taper * Math.abs(c) ** 1.5)
        const k = surface.vertex(point(x, y, depth), bone, shade, 0.5 + x * 1.41, 0.5 + y * 1.41)
        if (i) {
          const prev = j === 0 ? base + count - 1 : k - 1
          surface.quad(prev - count, k - count, k, prev)
        }
      }
    }
  }
  return { rings, point }
}

function face(b: SkinSurfaces, h: number, s: number) {
  const nose = aperture(s, h, [s * 0.226, 1.135, -7.567], [s * 0.46, 0.701, -0.62], 0.33, 0.32)
  nose.rings(b.black, [0.0001, 0.0001, -0.039, 0.11], [0.047, 0.026, -0.006, 0.26], [0.083, 0.043, 0.027, 0.61])
  nose.rings(
    b.plate,
    [0.083, 0.043, 0.027, 0.29],
    [0.102, 0.059, 0.044, 1.29],
    [0.13, 0.088, 0.027, 0.82],
    [0.176, 0.13, -0.058, 0.37],
  )
  const eye = aperture(s, h, [s * 0.537, 1.228, -6.619], [s * 0.752, 0.061, -0.66], 0.319, 0.59)
  eye.rings(b.black, [0.0001, 0.0001, 0.093, 0.24], [0.028, 0.071, 0.085, 0.27])
  eye.rings(b.eye, [0.028, 0.071, 0.085, 0.64], [0.067, 0.075, 0.082, 1.17], [0.151, 0.078, 0.063, 0.51])
  eye.rings(b.light, [0.151, 0.078, 0.063, 0.61], [0.174, 0.091, 0.048, 0.88])
  eye.rings(b.black, [0.174, 0.091, 0.048, 0.43], [0.213, 0.127, 0.025, 0.71], [0.259, 0.17, -0.171, 0.97])
  b.tooth.oval(eye.point(-0.01, 0.033, 0.091).toArray(), [0.008, 0.009, 0.008], h, 1.58, [0, 0, 0], 6)
  // The forehead ridge continues from the nose into the swept brow.
  b.plate.sweep(
    [
      [s * 0.183, 1.163, -7.376, 0.04],
      [s * 0.242, 1.232, -7.254, 0.077, 0.068],
      [s * 0.263, 1.225, -7.034, 0.062, 0.053],
      [s * 0.326, 1.226, -6.842, 0.004],
    ],
    h,
    { sides: 7, shade: f => 0.57 + f * 0.6 },
  )
  b.claw.sweep(
    [
      [s * 0.202, 1.201, -7.309, 0.065],
      [s * 0.214, 1.303, -7.258, 0.047],
      [s * 0.226, 1.365, -7.144, 0.001],
    ],
    h,
    { sides: 7, shade: f => 0.31 + f * 0.85 },
  )
  b.plate.sweep(
    [
      [s * 0.317, 1.178, -6.989, 0.001],
      [s * 0.393, 1.218, -6.833, 0.063, 0.059],
      [s * 0.507, 1.319, -6.645, 0.091, 0.066],
      [s * 0.609, 1.44, -6.431, 0.139, 0.094],
      [s * 0.653, 1.52, -6.16, 0.145, 0.102],
      [s * 0.727, 1.59, -5.94, 0.094, 0.068],
      [s * 0.848, 1.751, -5.658, 0.001],
    ],
    h,
    { sides: 9, shade: (t, a) => 0.64 + 0.56 * t + 0.18 * Math.cos(a * 4) },
  )
  b.plate.sweep(
    [
      [s * 0.382, 1.198, -6.882, 0.001],
      [s * 0.465, 1.123, -6.739, 0.044, 0.04],
      [s * 0.552, 1.121, -6.592, 0.053, 0.048],
      [s * 0.667, 1.194, -6.397, 0.077, 0.054],
      [s * 0.734, 1.305, -6.154, 0.002],
    ],
    h,
    { sides: 7, up: vec(s, 0, 0), shade: f => 0.46 + f * 0.54 },
  )

  // Cheek shields widen behind the eye and sit under the horn roots.
  for (let i = 0; i < 3; i++) {
    const y = 1.329 - i * 0.159,
      z = -6.274 - 0.127 * i
    b.plate.sweep(
      [
        [s * (0.521 - 0.057 * i), y - 0.105, z - 0.206, 0.012],
        [s * (0.621 - 0.03 * i), y - 0.042, z, 0.133, 0.087],
        [s * (0.729 - 0.018 * i), y + 0.048, z + 0.244, 0.18, 0.117],
        [s * (0.826 - 0.015 * i), y + 0.115 - 0.033 * i, z + 0.531, 0.116, 0.081],
        [s * (0.968 - 0.043 * i), y + 0.251 - 0.106 * i, z + 0.917 - 0.047 * i, 0.001],
      ],
      h,
      {
        up: vec(s, 0, 0),
        sides: 8,
        steps: 2,
        ridge: (_, a) => 1 + 0.11 * Math.cos(4 * a),
        shade: (f, a) => 0.37 + 0.75 * f + 0.12 * Math.cos(4 * a),
      },
    )
  }
  for (let i = 0; i < 2; i++) {
    const y = 0.902 - i * 0.172,
      z = -6.144 + i * 0.095
    b.claw.sweep(
      [
        [s * 0.448, y + 0.023, z - 0.19, 0.066],
        [s * 0.62, y, z, 0.103, 0.086],
        [s * 0.757, y - 0.033 - i * 0.051, z + 0.231, 0.068, 0.057],
        [s * (0.924 - 0.076 * i), y + 0.073 - i * 0.248, z + 0.63, 0.001],
      ],
      h,
      { sides: 7, steps: 2, shade: f => 0.17 + f * 0.96 },
    )
  }
}

function crown(b: SkinSurfaces, h: number, s: number) {
  const horn: Knot[] = [
    [s * 0.328, 1.391, -6.36, 0.154, 0.148],
    [s * 0.45, 1.561, -6.141, 0.251, 0.221],
    [s * 0.534, 1.735, -5.927, 0.238, 0.209],
    [s * 0.707, 1.875, -5.623, 0.178, 0.171],
    [s * 0.924, 1.884, -5.237, 0.137, 0.128],
    [s * 1.027, 1.863, -4.832, 0.093, 0.086],
    [s * 1.076, 1.972, -4.532, 0.047, 0.045],
    [s * 1.023, 2.263, -4.274, 0.001],
  ]
  const growth = (t: number, a: number) => Math.sin(79 * t + 2 * t * t + 0.42 * Math.sin(3 * a))
  b.horn.sweep(horn, h, {
    sides: 14,
    steps: 8,
    ridge: (t, a) => 1 + 0.092 * growth(t, a) * (1 - t) + 0.083 * Math.cos(5 * a + 0.82 * t * s),
    shade: (t, a) => 0.21 + 1.23 * t + 0.134 * growth(t, a) * (1 - t) + 0.073 * Math.cos(5 * a + 0.82 * t * s),
  })
  // Separate, overlapping facets fan out into three prongs of different length.
  for (let i = 0; i < 3; i++) {
    b.crystal.sweep(
      [
        [s * (0.244 + 0.088 * i), 1.418, -6.374, 0.132],
        [s * (0.361 + 0.119 * i), 1.731 - 0.094 * i, -6.016, 0.217, 0.17],
        [s * (0.493 + 0.187 * i), 1.921 - 0.143 * i, -5.742 + 0.112 * i, 0.169, 0.151],
        [s * (0.665 + 0.203 * i), 2.083 - 0.175 * i, -5.287, 0.127, 0.092],
        [s * (0.728 + 0.219 * i), 2.452 - 0.31 * i, -4.721 + 0.106 * i, 0.001],
      ],
      h,
      { sides: 6, steps: 2, shade: (t, a) => 0.31 + t * 1.13 + 0.146 * Math.cos(a * 3) },
    )
  }
}

export function sculptHead(rig: Rig, neck: Joint, b: SkinSurfaces) {
  const head = rig.bone('Occiput', [0, 0.97, -5.7], neck)
  const jaw = rig.bone('Jaw', [0, 0.85, -6.06], head)
  const tongue = rig.bone('Tongue', [0, 0.71, -6.39], jaw)
  const mouth = new THREE.Object3D()
  mouth.name = 'Breath origin'
  mouth.position.set(0, -0.37, -2.04)
  head.add(mouth)
  sculptJaws(b, head.slot, jaw.slot, tongue.slot)
  b.plate.sweep(
    [
      [0, 0.807, -7.774, 0.004],
      [0, 0.909, -7.72, 0.152, 0.055],
      [0, 1.066, -7.649, 0.128, 0.046],
      [0, 1.197, -7.531, 0.082, 0.027],
      [0, 1.256, -7.402, 0.001],
    ],
    head.slot,
    { sides: 8, shade: (f, a) => 0.46 + 0.39 * f + 0.102 * Math.cos(a * 4) },
  )
  for (const s of sides) {
    face(b, head.slot, s)
    crown(b, head.slot, s)
  }
  for (let i = 0; i < 4; i++) {
    const z = -7.296 + i * 0.327
    const y = [1.225, 1.292, 1.421, 1.602][i]
    const width = 0.112 + 0.041 * i
    b.plate.sweep(
      [
        [0, y - 0.103, z - 0.217, 0.026],
        [0, y + 0.009, z, width, 0.074 + 0.016 * i],
        [0, y + 0.102, z + 0.219, width * 0.81, 0.056 + 0.015 * i],
        [0, y + 0.176 + i * 0.024, z + 0.419, 0.001],
      ],
      head.slot,
      { sides: 8, shade: (t, a) => 0.38 + 0.93 * t + 0.094 * Math.cos(a * 4) },
    )
  }
  return { head, jaw, tongue, mouth }
}
