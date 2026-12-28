import type { Building } from '../flight'
import type { ContactProjection } from './contact-projection'

/** These stamps sit on the raised paving. The outer footprint remains on
 * the terrain. Each stamp retires with its parent structure on collapse. */
export function propContacts(layer: ContactProjection, b: Building) {
  if (b.kind !== 'house' && b.kind !== 'caravanserai') return
  const base = b.kind === 'house' ? 0.13 : 0.21
  function spot(u: number, v: number, r: number, d = r, core = 0.29, strength = 0.52) {
    layer.oval(b.x + u, b.z + v, r, d, 0, strength, core, b.y + base)
  }
  if (b.kind === 'house') {
    // Pair of water jars, barrel, sleeping platform and ladder inside.
    spot(0.32, -4.56, 0.76)
    spot(0.83, -3.71, 0.49)
    spot(-6.07, 3.19, 0.65, 0.65, 0.53)
    spot(3.75, -4.7, 2.74, 1.07, 0.71, 0.38)
    for (const x of [-1.79, -0.93]) spot(x, -3.02, 0.26, 0.25, 0.26, 0.43)
    for (const x of [-2.41, 1.62, 6.63]) spot(x, -3.45, 0.4, 0.39, 0.31, 0.49)
    spot(-2.54, 2.14, 0.63)
    spot(-2.71, 3.15, 0.42)
    for (const x of [-3.01, -2.07]) spot(x, 5, 0.29, 0.26)
  } else {
    for (let i = 0; i < 5; i++) {
      spot(i * 1.1 + 5.87, -9.63, 0.77, 0.77, 0.47, 0.48)
      spot(-9.23 + i * 1.1, 10.03, (0.38 + i * 0.046) * 1.31)
    }
  }
}
