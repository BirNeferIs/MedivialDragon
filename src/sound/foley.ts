import type { Cue } from '../audio-api'

// Short monophonic Foley sources. Spatialization and canyon reflections are
// applied at playback, so the same dry sound works on both sides of the rider.
export type Effect = Cue | 'wing' | 'membrane' | 'crack' | 'shard' | 'splash' | 'impact'
const rate = 24000
const tau = Math.PI * 2
const sine = Math.sin

export function noise(seed = 31) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2147483648 - 1
}

function render(seconds: number, compose: (s: Sample) => void) {
  const samples = new Float32Array(Math.ceil(seconds * rate))
  const random = noise(54 + samples.length)

  function layer(
    start: number,
    length: number,
    level: number,
    attack: number,
    falloff: number,
    wave: (t: number, u: number) => number,
  ) {
    const offset = Math.floor(rate * start)
    const size = Math.min(Math.floor(rate * length), samples.length - offset)
    for (let i = 0; i < size; i++) {
      const t = i / rate,
        u = i / size
      const fade = Math.min(1, t / attack, (size - i) / 180)
      samples[offset + i] += level * fade * Math.exp(-falloff * u) * wave(t, u)
    }
  }

  // A fundamental sweeping exponentially, optionally enriched with harmonics.
  function sweep(
    start: number,
    length: number,
    level: number,
    from: number,
    to: number,
    attack = 0.003,
    decay = 5,
    grit = 0,
  ) {
    let phase = 0
    layer(start, length, level, attack, decay, (_t, u) => {
      phase += (tau / rate) * (to + (from - to) * (1 - u) ** 4)
      return sine(phase) + grit * (sine(phase * 2) * 0.5 + sine(phase * 3) * 0.3)
    })
  }

  // Band-limited turbulence from two one-pole low passes. At low cutoffs a
  // noise burst reads as a thump, while the high bands give fine surface detail.
  function rush(
    start: number,
    length: number,
    level: number,
    lo: number,
    hi: number,
    attack = 0.003,
    decay = 5,
  ) {
    const a = 1 - Math.exp((-tau * lo) / rate),
      b = 1 - Math.exp((-tau * hi) / rate)
    let low = 0,
      high = 0
    layer(start, length, level / Math.sqrt(b), attack, decay, () => {
      const x = random()
      low += a * (x - low)
      high += b * (x - high)
      return high - low
    })
  }

  compose({ layer, sweep, rush, random })
  let peak = 0.01,
    square = 0
  for (const x of samples) {
    peak = Math.max(peak, Math.abs(x))
    square += x * x
  }
  const gain = Math.min(0.9 / peak, 0.147 / Math.sqrt(square / samples.length))
  for (let i = 0; i < samples.length; i++) samples[i] *= gain
  return samples
}

type Sample = {
  layer: (
    start: number,
    duration: number,
    level: number,
    attack: number,
    decay: number,
    wave: (t: number, u: number) => number,
  ) => void
  rush: (
    start: number,
    length: number,
    level: number,
    lo: number,
    hi: number,
    attack?: number,
    decay?: number,
  ) => void
  sweep: (
    start: number,
    length: number,
    level: number,
    from: number,
    to: number,
    attack?: number,
    decay?: number,
    grit?: number,
  ) => void
  random: () => number
}

export function toBuffer(ctx: AudioContext, samples: Float32Array<ArrayBuffer>) {
  const buffer = ctx.createBuffer(1, samples.length, rate)
  buffer.copyToChannel(samples, 0)
  return buffer
}

export function synthesize(effect: Effect) {
  switch (effect) {
    case 'wing':
      return render(0.83, ({ rush, sweep }) => {
        rush(0, 0.68, 0.86, 50, 480, 0.19, 3.5)
        rush(0.11, 0.61, 0.35, 280, 1800, 0.21, 4.7)
        sweep(0.12, 0.56, 0.24, 98, 35, 0.09, 4, 0.52)
        rush(0.25, 0.12, 0.12, 870, 5900, 0.016)
        rush(0.33, 0.41, 0.25, 110, 680, 0.05)
      })
    case 'membrane':
      return render(0.69, ({ rush, sweep, random }) => {
        // The taut edge snaps, then progressively slower ripples reach the tips.
        rush(0, 0.65, 0.72, 92, 810, 0.091, 3.4)
        for (let i = 0; i < 5; i++) {
          const t = 0.025 + i * (0.041 + 0.009 * i) + 0.014 * random()
          const pressure = 1 - i * 0.16
          rush(t, 0.13, 0.44 * pressure, 470, 3890, 0.011)
          sweep(t, 0.18, 0.14 * pressure, 162 + 48 * random(), 63, 0.007, 4, 0.75)
        }
      })
    case 'splash':
      return render(1.04, ({ rush, sweep, random }) => {
        rush(0, 0.66, 0.8, 76, 660, 0.021)
        rush(0.025, 1, 0.71, 720, 5600, 0.14, 4.2)
        // Smaller returning bubbles ring higher and live for less time.
        for (let i = 0; i < 34; i++) {
          const t = 0.12 + 0.39 * (1 + random())
          const f = 900 + 710 * random()
          sweep(t, 0.025 + 20 / f, 0.077, f, f * 1.67, 0.001)
          rush(t, 0.042, 0.15, 790, 4800, 0.0015)
        }
      })
    case 'reins':
      return render(0.38, ({ rush, random, sweep }) => {
        rush(0, 0.36, 0.45, 200, 3300, 0.036, 3.1)
        // Friction releases at irregular intervals as the fibres pull tight.
        for (let i = 0; i < 14; i++) {
          const t = 0.003 + i * 0.009 + i * i * 0.00055 + 0.002 * random()
          sweep(t, 0.044, 0.1 + i * 0.009, 290 + i * 24, 160 + i * 20, 0.001, 5, 0.8)
          rush(t, 0.026, 0.17, 600, 6000)
        }
      })
    case 'roar':
      return render(2.34, ({ rush, layer, sweep }) => {
        let throat = 0,
          fold = 0
        layer(0, 2.3, 1, 0.24, 1.6, (t, u) => {
          const pitch = 57 + 42 * sine(Math.PI * u ** 0.62) - 24 * u + 4 * sine(23 * t)
          throat += (tau * pitch * (1 + 0.034 * sine(114 * t))) / rate
          fold += (tau * (pitch * 0.526 + 3 * sine(21 * t))) / rate
          const grunt = sine(throat + 0.78 * sine(fold)) + 0.45 * sine(fold)
          const growl = Math.tanh(2.4 * grunt + 0.8 * sine(throat * 4.03))
          return growl * (0.51 + 0.17 * sine(131 * t) + 0.21 * sine(51 * t)) * (1 - u)
        })
        rush(0, 1.77, 0.77, 100, 900, 0.47, 2.8)
        rush(0.36, 1.8, 0.21, 610, 3320, 0.39)
        sweep(0.72, 1.55, 0.25, 106, 32, 0.21, 3, 1.1)
        rush(1.44, 0.88, 0.34, 180, 560, 0.17)
      })
    case 'fire':
    case 'oil':
      return render(1.87, ({ rush, sweep, random, layer }) => {
        const blast = effect === 'oil'
        sweep(0, 0.85, 0.57, blast ? 139 : 98, 31, 0.009, 5, 0.7)
        rush(0.007, 1.84, 1, 32, 290, blast ? 0.018 : 0.11, 5)
        rush(0, 1.24, 0.55, 240, 1600, blast ? 0.002 : 0.1, 6)
        rush(0.02, 0.75, 0.37, 1300, 6500, 0.032)
        if (blast)
          for (let i = 0; i < 12; i++) rush(0.26 + random() * 0.22, 0.055 + 0.04 * random(), 0.24, 340, 5000)
        else {
          let fold = 0
          layer(0, 1.6, 0.39, 0.04, 2.9, (t, u) => {
            fold += (tau * (52 + 29 * (1 - u) ** 3 + 6 * sine(t * 18.4) + random() * 18)) / rate
            const rasp = sine(fold) + 0.5 * sine(2.08 * fold) + 0.29 * sine(5.1 * fold)
            return Math.tanh(2 * rasp) * (0.65 + 0.27 * sine(13.6 * t) + 0.08 * sine(45 * t))
          })
        }
      })
    case 'impact':
      return render(0.57, ({ rush, sweep }) => {
        // A short, rough pressure pulse at the far end of the flame.
        rush(0, 0.5, 1, 62, 530, 0.013, 4.6)
        rush(0.01, 0.54, 0.56, 640, 4050, 0.052, 4)
        rush(0.034, 0.15, 0.35, 1300, 6900, 0.004)
        sweep(0.003, 0.32, 0.34, 142, 52, 0.007, 5, 0.82)
      })
    case 'collapse':
      return render(3.23, ({ rush, sweep, random }) => {
        // Timber gives way before the walls. Match the roof release, free
        // fall and short inelastic rebounds in combustion/fracture.ts.
        rush(0, 0.94, 0.87, 31, 430, 0.027, 3.3)
        sweep(0, 0.68, 0.4, 128, 37, 0.017, 4, 0.89)
        for (let i = 0; i < 9; i++) {
          const t = 0.014 + i * 0.068 + random() * 0.012
          rush(t, 0.171, 0.6, 470, 4900, 0.003)
          sweep(t, 0.16, 0.18, 277 + random() * 126, 83, 0.003, 5, 0.8)
        }
        rush(0.39, 2.54, 1.2, 28, 243, 0.68, 2.3)
        rush(0.89, 2.32, 0.59, 210, 1650, 0.38, 3.3)
        for (let i = 0; i < 43; i++) {
          const release = 0.34 + 0.29 * random()
          const fall = Math.sqrt((2 * (3.9 + 3.6 * random())) / 9.81)
          const t = release + fall
          const f = 163 + random() * 82
          rush(t, 0.43, 0.52, 39, 590, 0.006)
          sweep(t, 0.28, 0.22, f, 42, 0.004, 5, 0.61)
          rush(t, 0.152, 0.33, 740, 6450, 0.001)
          rush(t + fall * 0.33, 0.15, 0.19, 540, 5400)
          rush(t + fall * 0.71, 0.22, 0.09, 1200, 6600)
        }
      })
    case 'shock':
    case 'ice':
    case 'shard':
      return render(effect === 'shard' ? 0.44 : 1.34, ({ rush, sweep, random }) => {
        if (effect === 'shock') {
          sweep(0, 0.85, 0.68, 137, 27, 0.006, 5, 0.8)
          rush(0.01, 1.26, 0.9, 31, 550, 0.016)
        }
        rush(0, 0.27, 0.44, 900, 6700)
        rush(0, 0.89, 0.74, 350, 4300, 0.046, 4)
        for (let i = 0; i < 16; i++) {
          const delay = 0.27 * (1 + random()) ** 2
          const freq = 2000 + random() * 1260
          sweep(delay, 0.33, 0.073, freq * 1.142, freq, 0.001)
          sweep(delay, 0.23, 0.041, freq * 1.703, freq * 1.706, 0.001)
          rush(delay, 0.046, 0.21, 850, 6000)
        }
      })
    case 'step':
    case 'sandStep':
      return render(effect === 'step' ? 0.213 : 0.285, ({ rush, sweep, random }) => {
        const hard = effect === 'step'
        // The heel loads first. A short scrape follows as weight shifts
        // onto the ball of the foot, with a light rattle from the greave.
        sweep(0, 0.113, hard ? 0.59 : 0.27, hard ? 178 : 126, 62, 0.0028, 6, 0.33)
        rush(0.003, 0.149, 0.63, 127, hard ? 1480 : 540, 0.004, 4.1)
        rush(0.034, hard ? 0.092 : 0.212, 0.51, hard ? 1490 : 470, hard ? 4800 : 2550, 0.009, 4)
        if (hard) sweep(0.042, 0.123, 0.078, 1940, 1520, 0.001, 8, 0.18)
        else for (let i = 0; i < 9; i++) rush(0.059 + 0.046 * random(), 0.019, 0.17, 1600, 4600, 0.002, 4.3)
      })
    case 'land':
    case 'hit':
    case 'smash':
      return render(1.15, ({ rush, sweep, random }) => {
        sweep(0, 0.57, 0.47, effect === 'hit' ? 177 : 113, 37, 0.004, 6, 0.66)
        rush(0.002, 0.94, 0.96, 40, 530, 0.006)
        rush(0.009, 0.41, 0.4, 400, 2300, 0.013)
        if (effect !== 'hit')
          for (let i = 0; i < (effect === 'land' ? 11 : 36); i++) {
            const t = 0.055 + 0.19 * (1 + random()) ** 2
            sweep(t, 0.115, 0.15, 410 + random() * 270, 117, 0.001, 7, 0.48)
            rush(t, 0.105, 0.32, 650, 6800)
          }
      })
    case 'launch':
    case 'arrow':
      return render(0.64, ({ rush, sweep }) => {
        const heavy = effect === 'launch'
        rush(0, 0.16, 0.52, 260, 4700)
        sweep(0.01, 0.27, 0.31, heavy ? 147 : 324, heavy ? 81 : 217, 0.001, 7, 0.64)
        rush(0.03, 0.58, 0.48, 450, 2200, 0.067)
        sweep(0.055, 0.54, 0.052, 1240, 610, 0.079)
      })
    case 'steam':
      return render(1.74, ({ rush, sweep }) => {
        rush(0, 0.5, 0.71, 120, 780, 0.02)
        rush(0.03, 1.6, 0.7, 1400, 8100, 0.155, 4)
        sweep(0.06, 1.49, 0.031, 1720, 2280, 0.23, 4)
      })
    case 'crack':
      return render(0.17, ({ rush, sweep }) => {
        rush(0.001, 0.08, 0.66, 900, 6900, 0.001)
        rush(0.007, 0.153, 0.55, 390, 1900, 0.004)
        sweep(0, 0.073, 0.17, 670, 210, 0.002)
      })
    case 'start':
    case 'quest':
    case 'click':
      return render(effect === 'click' ? 0.18 : 1.73, ({ rush, sweep }) => {
        const f = effect === 'click' ? 612 : effect === 'quest' ? 487 : 182
        rush(0, 0.15, 0.36, 340, 4100, 0.002)
        for (const k of [1, 2.413, 3.79, 5.16])
          sweep(0, 1.64 / Math.sqrt(k), 0.16 / k, f * k, f * k * 0.995, 0.003, 6)
        if (effect !== 'click') rush(0.02, 1.5, 0.17, 85, 440, 0.18, 3)
      })
  }
}
