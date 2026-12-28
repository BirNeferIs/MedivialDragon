/**
 * Roof survey of the stronghold in local metres. An open throat is the sole
 * two-storey collision volume; the gatehouse roof is still solid above it.
 * Thin finials, flags, window ledges and individual blocks are decorative.
 */
export function palaceTop(x: number, z: number, y = Infinity, open = false): number {
  const a = Math.abs(x)
  const b = Math.abs(z)
  if (a > 95 || z < -73 || z > 78) return -Infinity

  // Bastions in the outer curtain, the twin gateposts and the inner keep.
  const inside = (cx: number, cz: number, radius: number) => (a - cx) ** 2 + (z - cz) ** 2 <= radius * radius
  if (inside(82, 60, 12)) return 46
  if (inside(82, -60, 12)) return 53
  if (inside(82, 0, 10.5)) return 41
  if (inside(20, 67, 9.8)) return 43
  if (inside(55, 29.2, 9.7)) return 58

  if (a < 20 && z >= 58 && z <= 78) {
    // Across the 15 m opening the ceiling follows the pointed arch profile.
    const s = a / 7.5
    const ceiling = 11.05 + 10.95 * Math.sqrt(Math.max(0, (1 - s) * (1 + 0.25 * s)))
    if (!open || s >= 1 || y + 1 >= ceiling) return 37
    return Math.max(0, ((62 - z) / 9) * 5.06)
  }
  if (a >= 78 && a <= 86 && b <= 60) return 35
  if ((z < -56 || (z > 56 && a >= 18)) && b <= 64 && a <= 82) return 35
  if (a < 7.5 && z > 53 && z < 58) return ((62 - z) / 9) * 5.06

  // Rear minaret and domes sit on the raised inner platform.
  const cupola = (cx: number, cz: number, r: number, floor: number) => {
    const d = Math.hypot(a - cx, z - cz) / r
    if (d > 1) return floor
    if (d < 0.095) return floor + r * 1.6 + 3.58
    return floor + r * (0.79 + 0.81 * Math.sqrt(1 - d * d) - 0.09 * d)
  }
  if (x < 0 && inside(49, -44, 6.5)) return cupola(49, -44, 5.6, 99.7)
  if (a <= 23 && z >= -43 && z <= -3) return cupola(0, -23, 18.5, 76)
  if (a >= 25 && a <= 52 && z >= -25 && z <= 5) return cupola(38.5, -10, 11, 64)
  if (a >= 24.8 && a <= 51.6 && z >= 13.8 && z <= 24.9) return 48.3
  if (a <= 55.42 && z >= -60.8 && z <= 31.1) return 37
  if (a >= 57.2 && a <= 70.3 && b <= 27.5) return 15
  if (a < 11.65 && z > 31.1 && z <= 49.4) return 5 + ((49.4 - z) / 18.95) * 5.03
  if (a <= 83 && z >= -58.5 && z <= 53.5) return 5
  return -Infinity
}
