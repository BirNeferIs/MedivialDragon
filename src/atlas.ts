import { clamp, HALF } from './land'

export const atlasHeight = 6000
export const atlasSlope = 0.397
const span = 2 * atlasHeight * atlasSlope
const magnifications = [1, 1.45, 2.1, 3, 4.4, 6] as const

/** Position the live perspective view at sea level. Keep its height at 6km.
 * Coordinates in the viewport are in CSS pixels, independent of render scale. */
export class Atlas {
  private level = 0
  private pointer: { id: number; startX: number; startY: number; x: number; y: number; moved: boolean } | null =
    null
  x = 0
  z = 0
  labels = true
  get zoom() {
    return magnifications[this.level]
  }
  get min() {
    return this.level === 0
  }
  get max() {
    return this.level === magnifications.length - 1
  }
  metres(w: number, h: number) {
    return span / (this.zoom * Math.min(w, h))
  }
  private pan(dx: number, dz: number) {
    const limit = Math.min(HALF, 1.7 * HALF * (1 - 1 / this.zoom))
    this.x = clamp(this.x + dx, -limit, limit)
    this.z = clamp(this.z + dz, -limit, limit)
  }
  zoomBy(steps: number, w: number, h: number, px = w / 2, py = h / 2) {
    const before = this.metres(w, h)
    this.level = clamp(this.level + Math.sign(steps), 0, magnifications.length - 1)
    const difference = before - this.metres(w, h)
    this.pan((px - w / 2) * difference, (py - h / 2) * difference)
  }
  reset() {
    this.level = 0
    this.x = this.z = 0
    this.pointer = null
  }
  press(key: string, w: number, h: number) {
    const n = this.metres(w, h) * Math.min(w, h) * 0.12
    if (key === 'KeyH') this.labels = !this.labels
    if (key === 'Digit0' || key === 'Numpad0' || key === 'Home') this.reset()
    if (key === 'Equal' || key === 'NumpadAdd') this.zoomBy(1, w, h)
    if (key === 'Minus' || key === 'NumpadSubtract') this.zoomBy(-1, w, h)
    if (key === 'ArrowRight') this.pan(n, 0)
    if (key === 'ArrowLeft') this.pan(-n, 0)
    if (key === 'ArrowDown') this.pan(0, n)
    if (key === 'ArrowUp') this.pan(0, -n)
  }
  begin(id: number, x: number, y: number) {
    this.pointer = { id, startX: x, startY: y, x, y, moved: false }
  }
  drag(id: number, x: number, y: number, w: number, h: number) {
    const p = this.pointer
    if (!p || p.id !== id) return
    if (!p.moved && Math.hypot(x - p.startX, y - p.startY) < 5) return
    p.moved = true
    const scale = this.metres(w, h)
    this.pan((p.x - x) * scale, (p.y - y) * scale)
    p.x = x
    p.y = y
  }
  cancel() {
    this.pointer = null
  }
  /** A drag should never leave a waypoint at its release position. */
  release(id: number) {
    if (!this.pointer || this.pointer.id !== id) return false
    const tap = !this.pointer.moved && this.labels
    this.cancel()
    return tap
  }
}
