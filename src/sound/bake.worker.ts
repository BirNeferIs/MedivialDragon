import { synthesize, type Effect } from './foley'

// Bake once during loading and transfer ownership of the PCM arrays back.
// No sample generation or synthesis runs on the Web Audio rendering thread.
self.onmessage = ({ data }: MessageEvent<Effect[]>) => {
  for (const effect of data) {
    const samples = synthesize(effect)
    self.postMessage({ effect, samples }, { transfer: [samples.buffer] })
  }
}
