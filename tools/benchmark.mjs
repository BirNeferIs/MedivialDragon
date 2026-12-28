// Run with node tools/benchmark.mjs [--webgl] [--json] [--seconds=2] [--strict]
// The developer build exposes window.absheron. Each run gets disposable storage.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { cpus, platform, totalmem } from 'node:os'
import { parseArgs } from 'node:util'

const { values } = parseArgs({
  options: {
    webgl: { type: 'boolean' },
    json: { type: 'boolean' },
    strict: { type: 'boolean' },
    seconds: { type: 'string', default: '2' },
  },
})
const duration = Number(values.seconds) * 1000
if (!(duration >= 500 && duration <= 30000)) throw Error('--seconds must be between 0.5 and 30')
const viewport = { width: 1440, height: 900 }
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser
try {
  await server.listen()
  const channel = process.env.CHROME_CHANNEL || 'chrome'
  browser = await chromium.launch({ channel, headless: true })
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
  const errors = new Set()
  page.on('pageerror', e => errors.add(e.message))
  page.on('console', msg => {
    if (msg.type() === 'error') errors.add(msg.text().slice(0, 400))
  })
  page.on('crash', () => errors.add('Rendering process crashed'))
  const check = () => {
    if (errors.size) throw Error([...errors].slice(0, 4).join('\n'))
  }
  await page.goto(server.resolvedUrls.local[0] + (values.webgl ? '?webgl' : ''))
  await page.locator('[data-action=start]').evaluate(button => {
    button.addEventListener(
      'click',
      () => {
        const start = performance.now()
        const observer = new MutationObserver(() => {
          if (!window.absheron?.active || !document.querySelector('.hud')) return
          observer.disconnect()
          const { memory } = window.absheron.renderer.info
          window.benchmarkLaunch = {
            clickToHudMs: Math.round(performance.now() - start),
            programs: memory.programs,
            trackedMiB: Math.round(memory.total / 2 ** 20),
          }
        })
        observer.observe(document.getElementById('ui'), { childList: true })
      },
      { once: true },
    )
  })
  await page.click('[data-action=start]')
  await page.waitForSelector('.hud,.error .modal', { timeout: 60000 })
  check()
  const environment = await page.evaluate(async () => {
    const g = window.absheron
    if (!g?.ready) throw Error('Game did not start')
    if (!window.benchmarkLaunch) throw Error('Game started without reporting a visible HUD')
    const probe = document.createElement('canvas').getContext('webgl2')
    const gl = probe?.getExtension('WEBGL_debug_renderer_info')
    const graphics = gl ? probe.getParameter(gl.UNMASKED_RENDERER_WEBGL) : 'Unreported'
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
    const adapter = g.renderer.backend.device?.adapterInfo
    return {
      backend: g.gpu ? 'WebGPU' : 'WebGL2',
      launch: window.benchmarkLaunch,
      graphicsProbe: graphics,
      adapter: adapter
        ? [adapter.vendor, adapter.architecture, adapter.description].filter(Boolean).join(' ')
        : null,
      levels: (await import('/src/settings.ts')).levels,
    }
  })
  if (values.webgl && environment.backend !== 'WebGL2') throw Error('WebGL2 was requested but not selected')
  const { levels, launch, ...graphics } = environment
  const hardware = {
    platform: platform(),
    processor: cpus()[0]?.model,
    memoryGiB: Math.round(totalmem() / 2 ** 30),
    browser: channel + ' ' + browser.version(),
    ...graphics,
  }

  // This runs inside Chrome. No instrumentation or alternate loop is added to the game.
  // Each sample spans a full frame of input, simulation, rendering and UI updates.
  const sample = async ({ quality, stress, duration }) => {
    const g = window.absheron
    const { life } = g.realm
    const { combat, flight } = g
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
    const before = await frame()
    g.settings.quality = quality
    if (stress && !window.benchmarkActors) {
      // A deliberately denser version of the opening scene, with all effects in view.
      // Reuse the game's real models and transitions instead of standalone particles.
      const wells = [],
        burning = [],
        frozen = []
      for (let x = -3; x <= 3; x++) {
        for (const depth of [151, 176, 201, 226]) {
          wells.push(life.add('well', flight.pos.x + x * 23, flight.pos.z - depth))
        }
      }
      for (const side of [-1, 1]) {
        const group = side < 0 ? burning : frozen
        for (const offset of [103, 131]) {
          for (const depth of [165, 195, 225, 255]) {
            const field = life.add(
              side < 0 ? 'saffron' : 'wheat',
              flight.pos.x + side * offset,
              flight.pos.z - depth,
            )
            group.push(field)
          }
        }
      }
      for (const a of [...wells, ...burning, ...frozen]) {
        const ndc = a.root.position.clone().project(g.cam)
        if (!(Math.max(Math.abs(ndc.x), Math.abs(ndc.y), Math.abs(ndc.z)) <= 1))
          throw Error('Stress actor outside camera frustum: ' + a.kind + ' ' + ndc.toArray())
      }
      for (const actor of [...wells, ...burning]) combat.ignite(actor, false)
      for (const actor of frozen) combat.ignite(actor, true)
      for (const b of g.realm.structures.keys()) {
        if (b.kind === 'palace' || b.kind === 'square') combat.coat(b, true)
      }
      window.benchmarkActors = { wells, burning, frozen }
    }
    let pulse = 0,
      next = 0
    const sustain = t => {
      const { wells, frozen } = window.benchmarkActors
      // Keep the same field fires alive for each tier, even on a slow GPU.
      for (const fire of combat.burning) fire.t = Math.min(2, fire.t)
      if (t >= next) {
        combat.fx.burst('oil', wells[(pulse * 5) % wells.length].root.position)
        combat.fx.burst('frost', frozen[pulse % frozen.length].root.position, 1.6)
        pulse++
        next = t + 180
      }
    }
    // Report the first 30 frames separately. Include the very first profile
    // change and any driver stalls before the steady-state sample begins.
    // The initial stress transition also includes generating its extra actors.
    const settle = stress && quality === 0 ? 4800 : 700
    const changed = performance.now()
    let early = before,
      worst = 0,
      count = 0
    while (performance.now() - changed < settle || count < 30) {
      const time = await frame()
      if (count < 30) {
        worst = Math.max(worst, time - early)
        early = time
        count++
      }
      if (stress) sustain(time)
    }
    let previous = await frame()
    const start = previous
    let calls = 0,
      triangles = 0,
      memory = 0,
      textures = 0
    const intervals = []
    do {
      const current = await frame()
      if (!g.active || g.mode !== 'flight' || document.hidden)
        throw Error(
          `Simulation suspended during benchmark: mode=${g.mode}, HP=${flight.hp}, active=${g.active}, document.hidden=${document.hidden}`,
        )
      if (stress) sustain(current)
      if (!(g.calls > 0)) throw Error('Game did not submit draw calls')
      const info = g.renderer.info
      calls = Math.max(calls, g.calls)
      triangles = Math.max(triangles, info.render.triangles)
      memory = Math.max(memory, info.memory.total)
      textures = Math.max(textures, info.memory.texturesSize)
      intervals.push(current - previous)
      previous = current
    } while (previous - start < duration)
    if (stress) {
      const { wells, burning, frozen } = window.benchmarkActors
      if (![...wells, ...burning].every(a => a.burning && !a.dead) || !frozen.every(a => a.frozen && !a.dead)) {
        throw Error('The artificial load changed during measurement')
      }
    }
    const round = x => Math.round(x * 100) / 100
    intervals.sort((a, b) => a - b)
    return {
      scenario: stress ? 'stress' : 'hover',
      buffer: g.canvas.width + '×' + g.canvas.height,
      first30Ms: round(early - before),
      first30MaxMs: round(worst),
      frames: intervals.length,
      fps: round((1000 * intervals.length) / (previous - start)),
      p95ms: round(intervals[Math.ceil(intervals.length * 0.95) - 1]),
      maxMs: round(intervals.at(-1)),
      peakDraws: calls,
      peakTriangles: triangles,
      trackedMiB: round(memory / 2 ** 20),
      texturesMiB: round(textures / 2 ** 20),
    }
  }

  const measurements = []
  for (const stress of [false, true]) {
    for (const [quality, profile] of levels.entries()) {
      let timer
      try {
        const timeout = new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('Benchmark stalled at ' + profile)), duration + 20000)
        })
        const result = await Promise.race([page.evaluate(sample, { quality, stress, duration }), timeout])
        check()
        measurements.push({ profile, ...result })
      } finally {
        clearTimeout(timer)
      }
    }
  }
  const guards = {
    average60fps: measurements.every(r => r.fps >= 60),
    p95Within16_67ms: measurements.every(r => r.p95ms <= 16.67),
    below1500Draws: measurements.every(r => r.peakDraws < 1500),
  }
  const notes = [
    'Headless Chromium, Vite dev build, 1440×900 CSS pixels at DPR 1. The buffer follows each preset.',
    'Hover at spawn, then the same view with 28 added oil wells, 8 saffron plots burning, 8 frozen wheat plots, frozen castles and repeated oil/frost bursts.',
    'Launch measures Start click to HUD insertion on the default preset, including module loading and GPU preparation.',
    'first30Ms and first30MaxMs cover the first 30 frame intervals after each preset change. The first stress transition also constructs the extra actors.',
    'FPS, p95 and maxMs use subsequent warm frames. requestAnimationFrame intervals include browser pacing and other system load, not GPU execution time.',
    'Memory is the Three.js tracked high-water mark per sample, including retained resources across tiers. This is not total VRAM.',
    'The graphics probe reports ANGLE. The active WebGPU adapter, when reported, may differ. Results are specific to this device and session.',
  ]
  if (values.json) {
    console.log(
      JSON.stringify({ hardware, viewport, launch, sampleMs: duration, measurements, guards, notes }, null, 2),
    )
  } else {
    console.log(hardware)
    console.log({ launch })
    console.table(measurements)
    console.log(guards)
    console.log(notes.join('\n'))
  }
  if (values.strict && !Object.values(guards).every(Boolean)) process.exitCode = 1
} finally {
  await browser?.close()
  await server.close()
}
