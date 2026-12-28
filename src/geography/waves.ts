import * as T from 'three/webgpu'
import {
  attribute,
  cameraPosition,
  float,
  mix,
  positionGeometry,
  smoothstep,
  texture,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import { HALF, RES, STEP, clamp, saltDistance, smooth, type Heightfield } from '../land'

export const seaLevel = -0.05
const tau = 2 * Math.PI

// Wavelength, amplitude (metres), bearing east of south (radians), phase.
// Deep water dispersion gives the short cross-seas a different speed to the
// north wind's long swell. Even coincident crests stay below the ice plates.
export const waveBands = [
  [24, 0.078, 0.28, 0.8],
  [12.7, 0.061, -0.47, 3.73],
  [7.4, 0.042, 0.88, 2.11],
  [4.6, 0.024, -0.2, 5.61],
].map(([length, amplitude, angle, phase]) => {
  const k = tau / length
  return {
    length,
    amplitude,
    phase,
    kx: k * Math.sin(angle),
    kz: k * Math.cos(angle),
    omega: Math.sqrt(9.81 * k),
  }
})

// Shared with surface effects, so their short waves fade at the same distance.
export const waveProfiles = [88, 128, 176, 224, 256].map((sectors, i) => ({
  sectors,
  near: [0.55, 0.47, 0.37, 0.31, 0.27][i],
  angle: tau / sectors,
}))

// Each ring's radial interval grows with its arc length. The last few rings
// only carry the flat horizon, beyond the camera's 20 km far plane.
export function waveGrid(quality: number) {
  const { sectors, near, angle } = waveProfiles[quality]
  const radii: number[] = []
  let radius = 0
  while (radius < 22000) {
    const step = near + radius * angle
    radius = step < waveBands[0].length * 0.35 ? radius + step : Math.min(22000, radius * 3)
    radii.push(radius)
  }
  const size = 1 + radii.length * sectors
  const pos = new Float32Array(3 * size)
  const span = new Float32Array(size)
  const index = new Uint16Array(3 * sectors * (radii.length * 2 - 1))
  span[0] = near
  let offset = 0
  for (let i = 0; i < sectors; i++) {
    const x = Math.cos(angle * i),
      z = Math.sin(angle * i)
    for (let j = 0; j < radii.length; j++) {
      const r = radii[j],
        start = 1 + j * sectors
      const a = start + i,
        b = start + ((i + 1) % sectors)
      pos[a * 3] = x * r
      pos[a * 3 + 2] = z * r
      span[a] = near + r * angle
      index[offset++] = j ? a - sectors : 0
      index[offset++] = b
      index[offset++] = a
      if (j) {
        index[offset++] = a - sectors
        index[offset++] = b - sectors
        index[offset++] = b
      }
    }
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(pos, 3))
  geometry.setAttribute('waveSpan', new T.BufferAttribute(span, 1))
  geometry.setIndex(new T.BufferAttribute(index, 1))
  geometry.computeVertexNormals()
  return geometry
}

/** R shallow depth, G full depth, B connection to the sea, A mineral tint. */
export function shelfMap(land: Heightfield) {
  const width = RES + 1
  const shelf = new Uint8Array(land.data.length * 4)
  for (let i = 0; i < land.data.length; i++) {
    const x = (i % width) * STEP - HALF,
      z = Math.floor(i / width) * STEP - HALF
    const depth = -land.data[i]
    shelf[i * 4] = Math.round(255 * clamp((depth + 2) / 10))
    shelf[i * 4 + 1] = Math.round(255 * clamp(depth / 54))
    shelf[i * 4 + 3] = Math.round(255 * (1 - smooth(0, 19, saltDistance(x, z))) * (x < -600 ? 1 : 0.61))
  }
  // Flood from the open eastern edge once. The two salt lakes and the
  // inland bridge channel have water, but no incoming sea waves or surf.
  const queue = new Uint32Array(land.data.length)
  let count = 0
  const visit = (i: number) => {
    if (shelf[4 * i + 2] === 0 && land.data[i] < seaLevel) {
      shelf[4 * i + 2] = 255
      queue[count++] = i
    }
  }
  for (let i = RES; i < land.data.length; i += width) visit(i)
  for (let j = 0; j < count; j++) {
    const i = queue[j]
    if (i % width) visit(i - 1)
    if (i % width !== RES) visit(i + 1)
    if (i >= width) visit(i - width)
    if (i + width < land.data.length) visit(i + width)
  }
  const map = new T.DataTexture(shelf, width, width)
  map.magFilter = map.minFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function shelfAt(map: T.Texture, xz: T.Node<'vec2'>) {
  const uv = xz.add(HALF + STEP / 2).div(2 * HALF + STEP)
  // Keep the actual depth right up to the shared mainland seam. Outside
  // the chart, let its last samples fade instead of extruding them to infinity.
  const offshore = smoothstep(HALF, HALF + 134, xz.x.abs().max(xz.y.abs()))
  return mix(texture(map, uv, 0), vec4(1, 1, 1, 0), offshore)
}

export function swell(map: T.Texture, clock: T.Node<'float'>, strength: T.Node<'float'>) {
  // The camera translates the sampling grid, never the phase of the waves.
  // Reading the render camera here also keeps paused photo views in focus.
  const xz = positionGeometry.xz.add(cameraPosition.xz)
  const chart = shelfAt(map, xz)
  const exposure = smoothstep(0.22, 0.6, chart.r)
    .mul(smoothstep(0.8, 1, chart.b))
    .mul(strength)
  const span = attribute('waveSpan', 'float').max(cameraPosition.y.mul(0.012))
  let height: T.Node<'float'> = float(0)
  let slope: T.Node<'vec2'> = vec2(0)
  for (const { length, amplitude, phase, kx, kz, omega } of waveBands) {
    const k = vec2(kx, kz)
    const theta = xz.dot(k).sub(clock.mul(omega)).add(phase)
    // Suppress each band before the grid undersamples it at grazing angles.
    const scale = smoothstep(length * 0.13, length * 0.34, span)
      .oneMinus()
      .mul(amplitude)
    height = height.add(theta.sin().mul(scale))
    slope = slope.add(k.mul(theta.cos().mul(scale)))
  }
  return {
    position: vec3(xz.x, height.mul(exposure), xz.y),
    slope: varying(slope.mul(exposure)),
  }
}
