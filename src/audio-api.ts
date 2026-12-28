import type { Vector3 } from 'three/webgpu'
import type { Breath, FireSource } from './effects-api'
export type Cue =
  | 'start'
  | 'ice'
  | 'fire'
  | 'arrow'
  | 'roar'
  | 'oil'
  | 'land'
  | 'step'
  | 'sandStep'
  | 'smash'
  | 'collapse'
  | 'steam'
  | 'hit'
  | 'quest'
  | 'click'
  | 'shock'
  | 'reins'
  | 'launch'
export type Mix = {
  master: number
  dragon: number
  breath: number
  wind: number
  music: number
  binaural: boolean
}
export interface GameAudio {
  start(): void
  play(cue: Cue, at?: Vector3): void
  configure(mix: Mix, muted: boolean): void
  /** Borrow the simulation's current data until the next update. */
  environment?(
    ground: (x: number, z: number) => number,
    fires: readonly FireSource[],
    beam: Breath | null,
    mapT: number,
    bank: number,
    clearance: number,
    companion?: Vector3,
    iceAt?: (x: number, z: number) => boolean,
  ): void
  update(
    dt: number,
    pos: Vector3,
    yaw: number,
    speed: number,
    storm: number,
    rider: boolean,
    flying: boolean,
    beam: 'ice' | 'fire' | null,
    paused: boolean,
    pitch?: number,
    wingPhase?: number,
  ): void
}
