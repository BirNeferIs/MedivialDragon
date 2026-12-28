import { fields, sites, villages, spawn } from '../land'
import type { Checkpoint } from '../checkpoint'

type Point = [number, number, number]
type Anchor = readonly [number, number, number]
const centers: [Anchor, Anchor][] = [
  [[70, 216, 23], sites.balaxani],
  [
    [70, 403, 27],
    [spawn.x, spawn.z, 37],
  ],
  [[252, 36, 65], sites.ramana],
  [[-230, -300, 176], sites.palace],
  [[-1120, 966, 90], sites.baki],
  [[867, -693, 80], sites.mardakan],
  [[411, -1470, 31], sites.nardaran],
  [[690, 666, 30], sites.suraxani],
  [[-863, -550, 88], sites.yanardag],
  [[1460, 15, 0], sites.sea],
  [[-955, -159, 145], sites.lair],
  [[50, -36, 0], sites.bridge],
  [[-530, 400, 34], sites.silk],
  [[-185, 226, 24], fields[0]],
  [[565, 663, 30], fields[1]],
  [[-663, 1002, 40], fields[2]],
  [[-940, 710, 32], fields[3]],
  [[-387, 266, 29], villages[0]],
  [[736, 490, 31], villages[1]],
  [[-882, 982, 45], villages[2]],
  [[613, -726, 55], villages[3]],
  [[115, -908, 47], villages[4]],
  [[-680, -790, 74], villages[5]],
]

// v1 saves refer to coordinates, not logical site names. Preserve local
// offsets from known landmarks, including every destructible settlement.
// A free-flight position over unmarked terrain stays at the same XZ.
function relocate([x, y, z]: Point): Point {
  let best = 146 * 146,
    point: Point = [x, y, z]
  for (const [[px, pz, ph], [nx, nz, nh]] of centers) {
    const d = (x - px) ** 2 + (z - pz) ** 2
    if (d >= best) continue
    best = d
    point = [nx + (x - px), Math.max(0, Math.min(2540, y + (nh - ph))), nz + (z - pz)]
  }
  return point
}
export function migrateCamp(state: Checkpoint): Checkpoint {
  if (state.world === 2) return state
  const broken = Array.isArray(state.broken)
    ? state.broken.flatMap(id => {
        if (typeof id !== 'string') return []
        const [kind, sx, sz] = id.split('/')
        const [x, , z] = relocate([Number(sx), 0, Number(sz)])
        return [[kind === 'palace' && x === sites.baki[0] ? 'city' : kind, x, z].join('/')]
      })
    : []
  const old = state.waypoint
  const waypoint = Array.isArray(old) && old.length === 3 && old.every(Number.isFinite) ? relocate(old) : null
  return { ...state, world: 2, position: relocate(state.position), waypoint, broken }
}
