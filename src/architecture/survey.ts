// Authored plans in metres. Keep the rotated wall runs and roof footprints
// independent of Three so collision queries need no mesh or trig at runtime.
export type PlanPoint = readonly [x: number, z: number]
export const roundRoof = (site?: string) => (site === 'mardakanRound' ? 22 : 25)

function frame(x: number, z: number, yaw: number) {
  return { x, z, yaw, c: Math.cos(yaw), s: Math.sin(yaw) }
}

export function run([ax, az]: PlanPoint, [bx, bz]: PlanPoint) {
  const length = Math.hypot(bx - ax, bz - az)
  return { ...frame((ax + bx) / 2, (az + bz) / 2, Math.atan2(az - bz, bx - ax)), length }
}

// In this winding the street/courtyard is on the negative local Z side.
export function inside(plan: readonly PlanPoint[], x: number, z: number) {
  let a = plan[plan.length - 1]
  for (const b of plan) {
    if ((b[0] - a[0]) * (z - a[1]) > (b[1] - a[1]) * (x - a[0])) return false
    a = b
  }
  return true
}

export const spur: PlanPoint[] = [
  [4.2, 4.9],
  [19.5, 4.9],
  [19.5, 1.4],
  [4.2, -4.9],
]

export const templeCourt: PlanPoint[] = [
  [-20, 19.5],
  [20, 19.5],
  [24, -11],
  [2, -23],
  [-24, -15],
]
export const templeEdge = templeCourt.map(([x, z]): PlanPoint => [(x * 19) / 13, (z * 19) / 13])
export const cellCounts = [4, 5, 5, 6, 6]
export const altarPiers = [-4.05, 4.05]

// A gate occupies the gap between the end towers. Vary wall direction and
// height as each district of the old town meets its neighbours.
type Bastion = readonly [x: number, z: number, radius: number, top: number]
export const bastions: Bastion[] = [
  [34, 67, 5.45, 33],
  [65, 58, 6.6, 20],
  [85, 28, 6, 24],
  [89, -7, 5.8, 19],
  [74, -43, 6, 22],
  [49, -62, 6.4, 20],
  [12, -68, 6.8, 22],
  [-28, -67, 6, 21],
  [-61, -55, 6.2, 24],
  [-84, -31, 6, 20],
  [-88, 2, 6.5, 25],
  [-77, 37, 5.6, 19],
  [-50, 57, 6.62, 23],
  [-13, 67, 5.45, 33],
]
export const townEdge = bastions.map(([x, z]): PlanPoint => [x, z])
export const walls = townEdge.slice(1).map((p, i) => ({
  ...run(townEdge[i], p),
  height: [16, 15, 14, 15, 16, 16, 17, 18, 16, 17, 14, 15, 17][i],
}))
export const gates = [0, 21] as const
export const minarets = [
  [-22, -25, 44],
  [54, 4, 36],
] as const
// x,z, roof, width, depth, dome radius
export const halls = [
  [-40, -25, 15, 24, 23, 9],
  [39, 6, 12, 20, 17, 7],
  [39, -33, 9, 23, 19, 5],
] as const

// Width and depth follow the facade, not world axes. The two lanes from
// the gates feed the bazaar, then split into narrower residential alleys.
type Plot = [x: number, z: number, width: number, depth: number, roof: number, yaw: number]
const plots: Plot[] = [
  [-43, 43, 13, 10, 9, -0.24],
  [-28, 46, 12, 11, 6.5, -0.15],
  [-14, 49, 10, 9, 11, 0.1],
  [46, 47, 12, 11, 9, 0.17],
  [60, 42, 11, 10, 6, 0.23],
  [-61, 29, 14, 12, 6.5, -0.36],
  [-44, 28, 13, 12, 11, 0.04],
  [-29, 31, 12, 10, 8, -0.11],
  [49, 31, 14, 12, 12, 0.07],
  [65, 25, 13, 11, 8, 0.38],
  [-69, 12, 12, 12, 12.5, -0.22],
  [-53, 12, 13, 9, 9, 0.12],
  [-38, 13, 11, 11, 7, 0.16],
  [-22, 14, 12, 9, 10, -0.18],
  [65, 9, 12, 11, 9, 0.16],
  [-72, -4, 14, 11, 8, 0.16],
  [-55, -3, 14, 10, 12, -0.06],
  [-40, -3, 12, 9, 6.5, 0.14],
  [-24, -1, 13, 10, 12, -0.21],
  [66, -6, 15, 10, 14, -0.04],
  [-70, -20, 13, 12, 9, 0.21],
  [16, -13, 14, 11, 8, -0.19],
  [34, -12, 15, 10, 11, -0.07],
  [51, -13, 10, 11, 6, -0.18],
  [63, -22, 12, 13, 10, -0.33],
  [-62, -36, 11, 10, 6, 0.43],
  [-8, -27, 10, 13, 8, -0.05],
  [11, -31, 14, 12, 12, 0.19],
  [-42, -48, 13, 11, 10, 0.24],
  [-26, -47, 13, 12, 7, 0.07],
  [-10, -48, 13, 11, 14, -0.06],
  [8, -48, 15, 9, 10, 0.02],
  [27, -51, 13, 10, 6, 0.17],
  [43, -50, 12, 9, 12, -0.24],
]

export const homes = plots.map(([x, z, width, depth, roof, yaw], i) => ({
  ...frame(x, z, yaw),
  width,
  depth,
  roof,
  upper: i % 4 === 1 || i % 7 === 0,
  balcony: roof > 7 && i % 3 !== 1,
}))
export const stalls = [frame(-12, 31, Math.PI / 2), frame(10.5, 32, -Math.PI / 2), frame(31, 32, -Math.PI / 2)]

function court(points: PlanPoint[]) {
  return points.slice(1).map((p, i) => run(points[i], p))
}
export const roundCourt = court([
  [3, 16],
  [10, 16],
  [17, 8],
  [17, -8],
  [10, -16],
  [-10, -16],
  [-17, -8],
  [-17, 8],
  [-10, 16],
  [-3, 16],
])
export const squareCourt = court([
  [3, 16],
  [17, 16],
  [17, -16],
  [-17, -16],
  [-17, 16],
  [-3, 16],
])
