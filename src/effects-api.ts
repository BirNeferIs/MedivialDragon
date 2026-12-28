import type { Group, Vector3, Scene } from 'three/webgpu'
export type Burst = 'flame' | 'frost' | 'steam' | 'shock' | 'smash' | 'oil' | 'dust' | 'spark'
export type Surface = 'ice' | 'glass' | 'frozen' | 'ash'
export type FireSource = { pos: Vector3; height: number }
export type Breath = { from: Vector3; to: Vector3; hit?: boolean; ice: boolean; power: boolean }
export interface FX {
  root: Group
  burst(kind: Burst, at: Vector3, scale?: number): void
  patch(kind: Surface, at: Vector3, radius: number): Group
  removePatch(p: Group): void
  update(
    dt: number,
    time: number,
    eye: Vector3,
    beam: Breath | null,
    fires: FireSource[],
    quality: number,
  ): void
  prewarm(scene: Scene): void
}
