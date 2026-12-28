import { clamp, type Site } from './land'
export type Rect = { x: number; y: number; w: number; h: number }
export type Anchor = {
  site: Site
  ax: number
  ay: number
  labelWidth: number
  labelHeight: number
  rank: number
}
export type Pin = Anchor & { x: number; y: number; label: 'top' | 'bottom' | 'none' }
export const overlaps = (a: Rect, b: Rect, space = 0) =>
  Math.abs(a.x - b.x) < a.w + b.w + space && Math.abs(a.y - b.y) < a.h + b.h + space

/** Reserve the player and journal first. Keep the objective & current selection
 * readable, then place the remaining names only where they fit. */
export function packPins(anchors: Anchor[], obstacles: Rect[], width: number, height: number, small: boolean) {
  const r = small ? 15 : 19
  const occupied = [...obstacles]
  const pins: Pin[] = []
  const legal = (p: Rect) =>
    p.x >= p.w + 4 && p.x <= width - 4 - p.w && p.y >= p.h + 4 && p.y <= height - 4 - p.h
  const vacant = (p: Rect) => legal(p) && !occupied.some(o => overlaps(o, p, 2))
  const addLabel = (p: Pin) => {
    const w = p.labelWidth / 2,
      h = p.labelHeight / 2
    for (const sign of [1, -1]) {
      const candidate = { x: p.x, y: p.y + sign * (r + 3 + h), w, h }
      if (!vacant(candidate)) continue
      p.label = sign > 0 ? 'bottom' : 'top'
      occupied.push(candidate)
      return
    }
  }
  for (const a of anchors.slice().sort((a, b) => b.rank - a.rank)) {
    const { ax, ay } = a
    let spot: Rect | undefined
    for (let radius = 0; radius <= Math.max(width, height) && !spot; radius += 7) {
      const count = radius ? Math.ceil((Math.PI * 2 * radius) / 11) : 1
      for (let n = 0; n < count; n++) {
        const phi = (Math.PI * 2 * n) / count + Math.atan2(ay - height / 2, ax - width / 2)
        const next = {
          x: clamp(ax + Math.cos(phi) * radius, r + 4, width - r - 4),
          y: clamp(ay + Math.sin(phi) * radius, r + 4, height - r - 4),
          w: r,
          h: r,
        }
        if (vacant(next)) {
          spot = next
          break
        }
      }
    }
    if (!spot) continue
    occupied.push(spot)
    const pin: Pin = { ...a, x: spot.x, y: spot.y, label: 'none' }
    pins.push(pin)
    if (a.rank >= 3) addLabel(pin)
  }
  for (const p of pins) {
    if (p.rank < 3 && (!small || p.rank >= 2)) addLabel(p)
  }
  return pins
}
