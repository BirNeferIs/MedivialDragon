// Reproducible flying scenes complement the static load in benchmark.mjs.
// These runs control start poses and held inputs in a disposable profile.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { parseArgs } from 'node:util'
import assert from 'node:assert/strict'

const { values } = parseArgs({
  options: {
    webgl: { type: 'boolean' },
    json: { type: 'boolean' },
    seconds: { type: 'string', default: '3' },
    quality: { type: 'string', default: '0,1,2,3,4' },
    strict: { type: 'boolean' },
  },
})
const duration = Number(values.seconds) * 1000
const profiles = ['Low', 'Medium', 'High', 'Ultra', 'Megacook']
const levels = values.quality.split(',').map(Number)
assert.ok(
  duration >= 2800 && duration <= 5500,
  'Use a sample between 2.8 and 5.5 seconds so each route stays in view.',
)
assert.ok(levels.length && levels.every(q => Number.isInteger(q) && q >= 0 && q <= 4))
const viewport = { width: 1440, height: 900 }
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', hmr: false, watch: null, port: 0 },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  const p = await browser.newPage({ viewport, deviceScaleFactor: 1 })
  const errors = []
  p.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 380))
  })
  p.on('pageerror', e => errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0] + (values.webgl ? '?webgl' : ''))
  await p.click('[data-action=start]')
  await p.waitForSelector('.hud,.error .modal', { timeout: 70000 })
  assert.deepEqual(errors, [])
  const backend = await p.evaluate(() => (window.absheron.gpu ? 'WebGPU' : 'WebGL2'))
  const results = []
  for (const quality of levels) {
    for (const scene of ['bridge', 'breath', 'race']) {
      const sample = await p.evaluate(
        async ({ quality, duration, scene }) => {
          const g = window.absheron,
            f = g.flight
          const frame = () => new Promise(requestAnimationFrame)
          if (g.race.active) g.leaveRace()
          g.settings.quality = quality
          g.restart(false)
          await frame()
          const pilot = () => {
            if (scene !== 'race') return
            const gate = g.race.gate.pos
            const e = Math.atan2(f.pos.x - gate.x, f.pos.z - gate.z) - f.yaw
            const turn = Math.atan2(Math.sin(e), Math.cos(e)) - f.turn * 0.15
            for (const key of ['KeyA', 'KeyD']) g.release(key)
            if (Math.abs(turn) > 0.024) g.press(turn > 0 ? 'KeyA' : 'KeyD')
          }
          let crossing = null
          if (scene === 'bridge') {
            const b = g.realm.collision.list.find(s => s.kind === 'bridge')
            crossing = b.z
            f.pos.set(b.x, 19, b.z + 162)
            g.press('ShiftLeft')
          } else if (scene === 'race') {
            g.startRace()
            g.race.time = 0
            g.press('ShiftLeft')
          } else g.press('KeyR')
          const epoch = await frame()
          let now = epoch
          while (now - epoch < 650) {
            pilot()
            now = await frame()
          }
          const start = now
          const intervals = []
          let metres = 0,
            maxDraws = 0,
            triangles = 0,
            peak = 0,
            wasUnder = false
          const at = f.pos.clone()
          while (now - start < duration) {
            pilot()
            const then = now
            now = await frame()
            intervals.push(now - then)
            const info = g.renderer.info
            maxDraws = Math.max(maxDraws, g.calls)
            peak = Math.max(peak, info.memory.total)
            triangles = Math.max(triangles, info.render.triangles)
            metres += at.distanceTo(f.pos)
            at.copy(f.pos)
            if (crossing !== null && Math.abs(f.pos.z - crossing) < 8 && f.pos.y < 40) wasUnder = true
          }
          const gates = g.race.passed
          const breathing = !!g.beam
          for (const key of ['ShiftLeft', 'KeyR', 'KeyA', 'KeyD']) g.release(key)
          const round = v => Math.round(v * 100) / 100
          intervals.sort((a, b) => a - b)
          const quantile = q => round(intervals[Math.ceil(q * intervals.length) - 1])
          const complete =
            scene === 'race' ? gates > 0 : scene === 'bridge' ? wasUnder && at.z < crossing - 8 : breathing
          return {
            fps: round((1000 * intervals.length) / (now - start)),
            p95ms: quantile(0.95),
            p99ms: quantile(0.99),
            maxMs: quantile(1),
            overBudgetPct: round((100 * intervals.filter(v => v > 16.72).length) / intervals.length),
            maxDraws,
            triangles,
            trackedMiB: round(peak / 2 ** 20),
            metres: round(metres),
            complete,
          }
        },
        { quality, scene, duration },
      )
      assert.deepEqual(errors, [])
      results.push({ profile: profiles[quality], scene, ...sample })
    }
  }
  const guards = {
    complete: results.every(s => s.complete),
    average60fps: results.every(s => s.fps >= 60),
    p95Within16_67ms: results.every(s => s.p95ms <= 16.67),
  }
  if (values.json)
    console.log(JSON.stringify({ backend, viewport, sampleMs: duration, results, guards }, null, 2))
  else {
    console.log(backend, viewport)
    console.table(results)
    console.log(guards)
  }
  if (!guards.complete || (values.strict && !Object.values(guards).every(Boolean))) process.exitCode = 1
} finally {
  await browser?.close()
  await server.close()
}
