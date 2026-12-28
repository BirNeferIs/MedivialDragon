import {
  bastions,
  halls,
  homes,
  minarets,
  roundCourt,
  run,
  spur,
  squareCourt,
  templeEdge,
  walls,
} from '../architecture/survey'
import type { Building } from '../flight'
import type { Lot } from './plots'
import type { ContactProjection } from './contact-projection'
import { propContacts } from './contact-props'

const halfTurn = Math.PI,
  quarter = Math.PI / 2

/** Trace only the outside edge of the footing. Gaps are measured to the
 * jambs, with a little clearance for projecting steps and trim. */
function outline(
  layer: ContactProjection,
  x: number,
  y: number | undefined,
  z: number,
  w: number,
  d: number,
  blur: number,
  gap = 0,
  door = 0,
  yaw = 0,
  both = false,
  alpha = 0.26,
) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  for (const side of [-1, 1]) {
    layer.wall(x + c * w * side, y, z - s * w * side, yaw + side * quarter, 2 * d, blur, alpha, true, true)
    const front = (left: number, right: number) => {
      if (right <= left) return
      const a = (left + right) / 2
      layer.wall(
        x + c * a + s * d * side,
        y,
        z - s * a + c * d * side,
        yaw + (side > 0 ? 0 : halfTurn),
        right - left,
        blur,
        alpha,
        side > 0 ? left === -w : right === w,
        side > 0 ? right === w : left === -w,
      )
    }
    if (gap && (side > 0 || both)) {
      front(-w, door - gap)
      front(door + gap, w)
    } else front(-w, w)
  }
}

export function masonry(layer: ContactProjection, b: Building) {
  const { x, y, z, kind } = b
  // Stop before the detailed objects vanish from the next architectural LOD.
  const reach = layer.reach
  layer.reach = kind === 'house' ? 0.24 : 0.42
  propContacts(layer, b)
  layer.reach = reach
  switch (kind) {
    case 'house':
      return outline(layer, x, y, z, 7.46, 6.49, 1.6, 1.18)
    case 'mill':
      return outline(layer, x - 1.02, undefined, z, 6.68, 5.22, 1.45, 1.27, 0, 0, true)
    // Open-fronted workshops have no shadow across the front of the pad.
    case 'forge':
      return outline(layer, x, y, z, 6.43, 4.97, 1.23, 8)
    case 'market':
      return outline(layer, x, y, z, 8.96, 4.81, 1.1, 10)
    case 'caravanserai':
      layer.ring(x, y + 0.21, z, 1.92, 1.31)
      return outline(layer, x, y, z, 29.6, 23.7, 2.39, 4.78)
    case 'ovdan':
      // The chamber, the descending stairs and the approach stay empty.
      layer.wall(x, y, z - 7.18, halfTurn, 11.16, 1.18, 0.24)
      for (const s of [-1, 1]) {
        layer.wall(x + s * 5.32, y, z - 4.08, s * quarter, 6.58, 1.26, 0.25)
        layer.wall(x + s * 3.75, y, z + 0.62, s * quarter, 3.88, 1.05, 0.24)
        layer.wall(x + s * 2.83, y, z + 4.58, s * quarter, 5.32, 0.73, 0.21)
      }
      return
    case 'city':
      for (const w of walls) {
        layer.wall(x + w.x + w.s * 3.24, y, z + w.z + w.c * 3.24, w.yaw, w.length, 2.68, 0.26)
      }
      for (const [u, v, radius] of bastions) {
        const gate = v === 67
        layer.ring(x + u, y, z + v, radius + 0.18, 2.28, gate ? 0.91 : 0, -Math.sign(u) * quarter)
      }
      layer.wall(x + 10.5, y, z + 77.2, 0, 5.71, 1.57, 0.24)
      // Paving inside İçərişəhər is 14 cm above the ground outside.
      for (const p of homes) {
        outline(layer, x + p.x, y + 0.14, z + p.z, p.width / 2, p.depth / 2, 1.22, 1.23, -0.21 * p.width, p.yaw)
      }
      for (const [u, v, , w, d] of halls) outline(layer, x + u, y + 0.14, z + v, w / 2, d / 2, 1.64, 2.01)
      for (const [u, v] of minarets) layer.ring(x + u, y + 0.14, z + v, 3.21, 1.56)
      return
    case 'palace':
      layer.wall(x, y, z - 63.5, halfTurn, 164, 3.5, 0.25)
      for (const s of [-1, 1]) {
        layer.wall(x + s * 85.5, y, z, s * quarter, 120, 3.5, 0.25)
        layer.wall(x + s * 50, y, z + 63.5, 0, 64, 3.5, 0.25)
        layer.wall(x + s * 13.75, y, z + 76, 0, 12, 2.52, 0.25)
        for (const v of [-60, 0, 60]) layer.ring(x + s * 82, y, z + v, v ? 10.59 : 9.21, 3.46)
        layer.ring(x + s * 20, y, z + 67, 8.65, 2.73)
      }
      return
    case 'square':
    case 'round':
      for (const w of kind === 'square' ? squareCourt : roundCourt) {
        layer.wall(x + w.x + w.s * 0.87, undefined, z + w.z + w.c * 0.87, w.yaw, w.length + 1, 1.34, 0.24)
      }
      if (kind === 'round') layer.ring(x, y, z, 7.42, 1.72, 1.57, -1.26)
      else outline(layer, x, y, z, 8.52, 8.52, 1.42, 2.16)
      return
    case 'temple':
      for (let i = 1; i < templeEdge.length; i++) {
        const w = run(templeEdge[i], templeEdge[(i + 1) % templeEdge.length])
        layer.wall(x + w.x + w.s * 0.26, undefined, z + w.z + w.c * 0.26, w.yaw, w.length, 1.47, 0.235)
      }
      for (const s of [-1, 1]) layer.wall(x + s * 16.6, y, z + 28.68, 0, 25.52, 1.47, 0.24)
      return
    case 'maiden':
      layer.ring(x, y, z, 10.04, 2.14, 0.22, -quarter)
      for (let i = 1; i < spur.length; i++) {
        const w = run(spur[i - 1], spur[i])
        layer.wall(x + w.x, y, z + w.z, w.yaw, w.length, 1.21, 0.23)
      }
      return
    case 'bridge':
      // Only the exposed flanks of the stone piers, never the span.
      for (const u of [-96, -32, 32, 96]) {
        for (const s of [-1, 1]) layer.wall(x + u, undefined, z + 7.37 * s, 0, 9.9, 2.12, 0.24)
      }
  }
}

export function rubble(layer: ContactProjection, b: Building) {
  const large = b.kind === 'caravanserai'
  // The remaining courses are low, set inside the vanished façade, and
  // can face either way. Preserve both lanes through the khan.
  outline(
    layer,
    b.x,
    b.y,
    b.z,
    large ? 28.21 : 7.32,
    large ? 22.21 : 5.19,
    0.93,
    large ? 5 : 1.68,
    0,
    0,
    true,
    0.19,
  )
}

export function fixture(layer: ContactProjection, p: Lot) {
  const { x, y, z, scale } = p
  if (p.type === 'tree') layer.oval(x, z, 2.1 * scale, 2.1 * scale, 0, 0.3, 0.44, y)
  if (p.type === 'trough') outline(layer, x, y, z, 3.13, 1.22, 0.87)
  for (const side of [-1, 1]) {
    if (p.type === 'textiles') layer.oval(x + 4.05 * side, z, 0.88, 0.89, 0, 0.3, 0.23, y)
    if (p.type === 'pergola') {
      for (const v of [-3, 3]) layer.oval(x + 5.3 * side, z + v, 1.14, 1.14, 0, 0.32, 0.28, y)
    }
  }
}
