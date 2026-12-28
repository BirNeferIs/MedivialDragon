import { Mason, type Finish } from '../architecture/geometry'
import { random } from '../land'

// Low enough to cross on foot. Never fill the central road of the khan.
// All ash, charred roof beams and stone courses share one atlas draw.
export function ruin(courtyard: boolean) {
  const m = new Mason(0)
  const rand = random(courtyard ? 3218 : 4011)
  const sizeX = courtyard ? 28 : 7.1
  const sizeZ = courtyard ? 22 : 5
  const perimeter = (x: number, z: number) => !courtyard || Math.abs(x) > 19.5 || Math.abs(z) > 14
  if (courtyard) {
    const dust: Finish = ['ashlar', 0x53453c]
    for (const s of [-1, 1]) {
      m.block(s * 24, -0.51, 0, 8.1, 0.56, 44, dust)
      m.block(s * 12.1, -0.51, 18.3, 15.5, 0.56, 7.4, dust)
    }
    m.block(0, -0.51, -18.3, 40, 0.56, 7.4, dust)
  }
  for (let i = 0; i < (courtyard ? 86 : 11); i++) {
    const x = (rand() * 2 - 1) * sizeX * 0.94
    const z = (rand() * 2 - 1) * sizeZ * 0.94
    if (!perimeter(x, z)) continue
    const r = 1.45 + rand() * 2.3
    const h = 0.13 + rand() * 0.29
    m.lathe(
      x,
      -0.048,
      z,
      [
        [r, 0],
        [r * 0.79, 0.094],
        [r * 0.29, h],
        [0.04, h + 0.04],
      ],
      ['smooth', i % 2 === 0 ? 0x504944 : 0x39322e],
      10,
    )
  }
  // Short interrupted runs still read as the building's old footprint.
  for (const side of [-1, 1]) {
    for (const axis of [false, true]) {
      const span = axis ? sizeX : sizeZ
      for (let d = -span + 0.66; d < span; d += 1.27) {
        if (rand() < 0.27 || (axis && side > 0 && Math.abs(d) < (courtyard ? 5 : 1.6))) continue
        const x = axis ? d : side * sizeX
        const z = axis ? side * sizeZ : d
        m.at(x, -0.065, z, (axis ? 0 : Math.PI * 0.5) + rand() * 0.13, () => {
          m.block(0, 0, 0, 1.26, 0.31, 0.7, ['ashlar', 0x805e4c], 0.04)
          if (rand() > 0.41)
            m.block(0.13, 0.31, 0, 1.01, 0.28 + rand() * 0.28, 0.67, ['ashlar', 0x54483e], 0.119)
        })
      }
    }
  }
  for (let i = 0; i < (courtyard ? 590 : 139); i++) {
    const x = (rand() * 2 - 1) * sizeX,
      z = (rand() * 2 - 1) * sizeZ
    if (!perimeter(x, z)) continue
    const tint: Finish = i % 5 === 0 ? ['slate', 0x615251] : ['ashlar', i % 3 === 0 ? 0x413839 : 0x91776a]
    const s = 0.23 + rand() * 0.75
    m.at(x, -0.095, z, rand() * Math.PI, () => {
      if (i % 13 === 0) m.block(0, 0.13, 0, 2 + rand() * 1.6, 0.24, 0.29, ['oak', 0x34231d], 0.032)
      else m.block(0, 0, 0, s * 1.41, 0.28 + rand() * 0.54, s, tint, s * 0.19)
    })
  }
  return m.mesh('ruin')
}
