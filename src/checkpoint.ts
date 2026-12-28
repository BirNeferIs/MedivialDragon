import { Vector3 } from 'three/webgpu'
import { HALF, clamp } from './land'
import { perchY, type Building, type Flight } from './flight'
import type { Realm } from './realm'
import { read, write } from './settings'
import { migrateCamp } from './geography/legacy'

type Point = [number, number, number]
export interface Checkpoint {
  world?: 2
  position: Point
  yaw: number
  clock: number
  sunset: number
  grounded: boolean
  rider: boolean
  foot: boolean
  broken: string[]
  waypoint: Point | null
}

const id = (b: Building) => [b.kind, b.x, b.z].join('/')
const validPoint = (p: unknown): p is Point =>
  Array.isArray(p) &&
  p.length === 3 &&
  p.every(Number.isFinite) &&
  Math.abs(p[0]) < HALF &&
  Math.abs(p[2]) < HALF &&
  p[1] >= 0 &&
  p[1] <= 2540

export function checkpoint(f: Flight, time: number, sunset: number, marker: Vector3 | null): Checkpoint {
  return {
    world: 2,
    position: f.pos.toArray(),
    yaw: f.yaw,
    clock: time,
    sunset,
    grounded: f.grounded,
    rider: f.rider,
    foot: f.foot,
    waypoint: marker?.toArray() ?? null,
    broken: f.collision.list.filter(b => b.broken).map(id),
  }
}
export function savePosition(f: Flight, time: number, sunset: number, marker: Vector3 | null) {
  // Do not replace a viable position with the frame in which the rider fell.
  if (f.hp > 0) write('camp', checkpoint(f, time, sunset, marker))
}

export function restorePosition(f: Flight, realm: Realm, state = read<Checkpoint | null>('camp', null)) {
  if (!state || !validPoint(state.position) || ![state.yaw, state.clock, state.sunset].every(Number.isFinite))
    return
  state = migrateCamp(state)
  const broken = new Set(Array.isArray(state.broken) ? state.broken : [])
  for (const b of f.collision.list) if (broken.has(id(b))) realm.breakStructure(b)
  const [x, y, z] = state.position
  const floor = f.collision.at(x, z, y)
  // New sessions have no live projectiles, mist or temporary ice. Restore the
  // rider in the air above water and re-evaluate roofs against the current map.
  f.rider = state.rider === true
  f.grounded = state.grounded === true && f.collision.dry(x, z) && Math.abs(floor - y) < 3
  f.foot = f.grounded && f.rider && state.foot === true
  const height = f.grounded ? floor + (f.foot ? 0 : 2.5) : Math.max(y, floor + 2.5)
  f.pos.set(x, clamp(height, 0, 2540), z)
  f.yaw = Math.atan2(Math.sin(state.yaw), Math.cos(state.yaw))
  f.perched =
    f.grounded && !f.foot
      ? (f.collision.perches.find(b => Math.hypot(x - b.x, z - b.z) < 9 && Math.abs(perchY(b) - floor) < 0.5) ??
        null)
      : null
  return {
    time: clamp(state.clock, 0, 1e7),
    sunset: state.sunset % 330,
    marker: validPoint(state.waypoint) ? new Vector3(...state.waypoint) : null,
  }
}
