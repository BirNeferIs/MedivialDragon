import type { SkinSurfaces } from './materials'
import { vec, type Influence, type Knot } from './sculpt'

/**
 * A wrapping throat plate, from the recessed front edge to the free lip.
 * The hot seam shares its edges with the relief so it cannot float off
 * when the neck bends. Each point takes the weights of its spine station.
 */
export function throatPlate(
  b: SkinSurfaces,
  z: number,
  spacing: number,
  profile: (z: number) => Required<Knot>,
  weight: (z: number) => Influence,
) {
  // Distance along the plate, projection from the skin, local shade.
  const rows = [
    [-0.27, -0.028, 0.18],
    [0.04, 0.032, 0.42],
    [0.5, 0.063, 0.9],
    [0.73, 0.074, 1.12],
    [0.783, 0.07, 0.88],
    [0.88, 0.046, 0.53],
    [0.91, -0.021, 0.23],
  ]
  const across = 16
  const strip = (from: number, to: number, lit = false) => {
    const batch = lit ? b.light : b.plate
    for (let i = from; i <= to; i++) {
      const [f, relief, shade] = rows[i]
      for (let j = 0; j <= across; j++) {
        const u = (2 * j) / across - 1
        const arch = Math.cos((u * Math.PI) / 2)
        const a = 1.28 * u
        const fluting = Math.cos(9 * a + z * 4.6)
        const edge = i === 4 ? 0.024 * fluting : 0
        const station = z + spacing * (f + edge + 0.43 * arch - 0.125 * Math.abs(u) + 0.026 * fluting)
        const [, y, pz, width, height] = profile(station)
        const slope = (profile(station + 0.03)[1] - profile(station - 0.03)[1]) / 0.06
        const lift = relief * (0.58 + 0.42 * arch) - 0.083 * u ** 8 + 0.019 * Math.max(0, 1 - 5 * Math.abs(u))
        const drop = (Math.cos(a) * (height + lift)) / Math.hypot(1, slope)
        const point = vec(Math.sin(a) * (width + lift), y - drop, pz + slope * drop)
        const k = batch.vertex(point, weight(pz), shade * (0.86 + 0.14 * Math.cos(9 * a)), j / across, f * 0.31)
        if (i > from && j) batch.quad(k - across - 2, k - across - 1, k, k - 1)
      }
    }
  }
  strip(0, 3)
  strip(3, 4, true)
  strip(4, 6)
}
