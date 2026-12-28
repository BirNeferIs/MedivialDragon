import { read, write } from './settings'
import type { Site } from './land'

export const milestones = ['burn', 'shock', 'rampart', 'ship', 'steam', 'gate', 'upgrade'] as const
export const destinations: Site[] = ['balaxani', 'saffron', 'ramana', 'sea', 'sea', 'palace', 'lair']
export type Event = (typeof milestones)[number]
export const upgrades = ['plasma', 'crystal', 'armor'] as const
export type Upgrade = (typeof upgrades)[number]
const blank = { shards: 0, accomplished: [] as Event[], plasma: 0, crystal: 0, armor: 0 }
export class Journey {
  data = structuredClone(blank)
  constructor(load = true) {
    if (load) {
      const stored = read('journey', blank)
      if (Array.isArray(stored?.accomplished) && Number.isSafeInteger(stored.shards)) {
        this.data.accomplished = milestones.filter(id => stored.accomplished.includes(id))
        this.data.shards = Math.max(0, stored.shards)
        for (const id of upgrades) if ([0, 1, 2].includes(stored[id])) this.data[id] = stored[id]
      }
    }
  }
  reset() {
    this.data = structuredClone(blank)
  }
  get step() {
    return milestones.findIndex(k => !this.data.accomplished.includes(k))
  }
  get site() {
    return destinations[this.step]
  }
  reward(event: Event) {
    if (this.data.accomplished.includes(event)) return false
    this.data.accomplished.push(event)
    this.data.shards += 3
    this.save()
    return true
  }
  loot() {
    this.data.shards++
    this.save()
  }
  buy(item: Upgrade) {
    const cost = 3 + 2 * this.data[item]
    if (this.data[item] >= 2 || this.data.shards < cost) return false
    this.data.shards -= cost
    this.data[item]++
    this.reward('upgrade')
    this.save()
    return true
  }
  save() {
    write('journey', this.data)
  }
}
