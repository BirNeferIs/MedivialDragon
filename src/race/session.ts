import { Flight } from '../flight'
import { read, write } from '../settings'
import { CaspianRace, start, startYaw } from './course'

/** A race is a detour. No respawn, inventory changes or quest resets. */
export class RaceSession extends CaspianRace {
  home: Flight | null = null

  launch(f: Flight) {
    if (!this.home) {
      this.home = Object.assign(new Flight(f.collision), f, {
        pos: f.pos.clone(),
        landing: f.landing?.clone() ?? null,
      })
    }
    f.reset()
    f.pos.copy(start)
    f.yaw = startYaw
    this.begin(read<number>('caspian-record', 0))
  }

  advance(dt: number, f: Flight) {
    const event = this.step(dt, f.pos)
    if (event === 'gate') f.energy = Math.min(100, f.energy + 32)
    if (event === 'finish') {
      f.speed = f.rise = f.pitch = f.bank = 0
      if (this.record) write('caspian-record', this.best)
    }
    return event
  }

  leave(f: Flight) {
    if (!this.home) return
    const ice = f.ice
    const { pos, ...state } = this.home
    Object.assign(f, state)
    f.ice = ice
    f.pos.copy(pos)
    const floor = f.collision.at(pos.x, pos.z, pos.y)
    if (f.grounded && (!f.collision.dry(pos.x, pos.z) || Math.abs(pos.y - floor) > 3)) {
      f.grounded = f.foot = false
      f.perched = null
    }
    f.pos.y = Math.max(f.pos.y, floor + (f.foot ? 0 : 2.5))
    this.home = null
    this.end()
  }
}
