// Local acceptance run. Gameplay state is read only, inputs are real DOM events.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'

const gl = process.argv.includes('--webgl')
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
})
const out = 'tmp/race-' + (gl ? 'gl' : 'gpu')
let browser
try {
  await mkdir(out, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e.stack)))
  p.on('console', e => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 1100))
  })
  const shot = name => p.screenshot({ path: out + '/' + name + '.jpg', quality: 92 })
  const wait = (fn, args, timeout = 16500) => p.waitForFunction(fn, args, { timeout })
  const tap = k => p.keyboard.press(k)
  const play = async () => {
    await p.click('[data-action=start]')
    await p.waitForSelector('.hud,.error .modal', { timeout: 70000 })
    assert.deepEqual(errors, [])
    await wait(() => window.absheron?.ready)
  }
  const map = async () => {
    await tap('m')
    await wait(() => window.absheron.mapT === 1)
    await wait(() => document.getElementById('height').textContent.includes('6000'))
  }

  await p.goto(server.resolvedUrls.local[0] + (gl ? '?webgl' : ''), { waitUntil: 'networkidle' })
  await play()
  const startState = () =>
    p.evaluate(() => {
      const g = window.absheron,
        f = g.flight
      return [f.pos.toArray(), f.rider, f.foot, f.yaw, f.energy, f.hp, g.journey.data]
    })
  const home = await startState()
  await tap('t')
  await wait(() => window.absheron.race.active)
  await shot('grid')
  await tap('Escape')
  await p.waitForSelector('.pause.modal')
  const paused = await p.evaluate(() => window.absheron.race.time)
  await p.waitForTimeout(185)
  assert.equal(await p.evaluate(() => window.absheron.race.time), paused)
  await tap('Escape')
  await tap('t')
  assert.deepEqual(await startState(), home)
  console.log('OK • race start, pause, cancel and return')
  await map()
  await p.click('.pin[data-site=sea]')
  await p.click('[data-game=KeyT]')
  await wait(() => !window.absheron.mapT && window.absheron.race.active)
  await p.keyboard.down('w')
  await p.keyboard.down('Shift')
  await wait(() => window.absheron.race.time > 0)
  const seen = new Set()
  let steering = '',
    frames = 0
  const until = Date.now() + 85000
  try {
    while (Date.now() < until) {
      const [yaw, turn, dx, dz, passed, done] = await p.evaluate(() => {
        const { race, flight } = window.absheron
        const goal = race.gate?.pos || flight.pos
        return [
          flight.yaw,
          flight.turn,
          goal.x - flight.pos.x,
          goal.z - flight.pos.z,
          race.passed,
          race.finished,
        ]
      })
      if (done) break
      const error = Math.atan2(-dx, -dz) - yaw
      const relative = Math.atan2(Math.sin(error), Math.cos(error)) - turn * 0.15
      const key = relative > 0.024 ? 'a' : relative < -0.024 ? 'd' : ''
      if (key !== steering) {
        if (steering) await p.keyboard.up(steering)
        steering = key
        if (key) await p.keyboard.down(key)
      }
      if (!seen.has(passed)) {
        seen.add(passed)
        if ([1, 5, 11].includes(passed)) await shot('gate-' + passed)
      }
      await p.waitForTimeout(38)
      frames++
    }
  } finally {
    for (const code of ['w', 'Shift', 'a', 'd']) await p.keyboard.up(code)
  }
  await shot('finish')
  assert.deepEqual([...seen], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  const result = await p.evaluate(() => {
    const r = window.absheron.race
    return [r.passed, r.place, r.time, r.best, r.record, r.finished]
  })
  assert.equal(result[0], 13)
  assert.equal(result[2], result[3])
  assert.equal(result[4], true)
  assert.equal(result[5], true)
  console.log('OK • all 13 gates', result, 'keyboard samples', frames)
  await tap('Enter')
  await wait(() => window.absheron.race.time < 0)
  assert.equal(await p.evaluate(() => window.absheron.race.best), result[2])
  await p.click('[data-game=KeyT]')
  assert.deepEqual(await startState(), home)
  assert.deepEqual(errors, [])
  console.log('OK • retry, saved record and return to quest', gl ? 'WebGL 2' : 'WebGPU')
  await tap('Escape')
  await p.click('[data-action=home]')
  await p.reload({ waitUntil: 'networkidle' })
  await p.click('[data-action=race]')
  await wait(() => window.absheron?.race.active, undefined, 70000)
  assert.equal(await p.evaluate(() => window.absheron.race.best), result[2])
  await tap('t')
  assert.deepEqual(await startState(), home)
  assert.deepEqual(errors, [])
  console.log('OK • launch race from main menu on reload and return with quest intact')
} finally {
  await browser?.close()
  await server.close()
}
