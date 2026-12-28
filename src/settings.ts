import type { Lang } from './words'
import { languages } from './words'
import type { Mix } from './audio-api'

export const levels = ['Low', 'Medium', 'High', 'Ultra', 'Megacook']
export type Settings = {
  lang: Lang
  quality: number
  mix: Mix
  muted: boolean
  stats: boolean
  reduced: boolean
  motionBlur: boolean
}
export const defaults: Settings = {
  lang: 'az',
  quality: 2,
  mix: { master: 0.78, dragon: 0.6, breath: 0.54, wind: 0.46, music: 0.75, binaural: true },
  muted: false,
  stats: false,
  reduced: false,
  motionBlur: true,
}
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem('absheron-v1-' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
export function write<T>(key: string, value: T) {
  try {
    localStorage.setItem('absheron-v1-' + key, JSON.stringify(value))
  } catch {
    /* Storage may be unavailable in a private context. */
  }
}
export function getSettings() {
  const v = read('settings', structuredClone(defaults))
  if (!Object.hasOwn(languages, v.lang) || !levels[v.quality] || !v.mix) return structuredClone(defaults)
  v.mix = { ...defaults.mix, ...v.mix }
  return { ...defaults, ...v }
}
