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
const out = 'tmp/touch-' + (gl ? 'gl' : 'gpu')
let browser
try {
  await mkdir(out, { recursive: true })
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
  const p = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  const errors = []
  p.on('pageerror', e => errors.push(String(e.stack)))
  p.on('console', e => {
    if (e.type() === 'error') errors.push(e.text().slice(0, 1100))
  })
  const shot = name => p.screenshot({ path: out + '/' + name + '.jpg', quality: 92 })
  const wait = (fn, args, timeout = 16500) => p.waitForFunction(fn, args, { timeout })
  const play = async () => {
    await p.tap('[data-action=start]')
    await p.waitForSelector('.hud,.error .modal', { timeout: 70000 })
    assert.deepEqual(errors, [])
    await wait(() => window.absheron?.ready)
  }
  await p.goto(server.resolvedUrls.local[0] + (gl ? '?webgl' : ''), { waitUntil: 'networkidle' })
  await play()
  const input = await p.context().newCDPSession(p)
  const hold = async (code, expect) => {
    const b = await p
      .locator('[data-held=' + code + ']:visible')
      .first()
      .boundingBox()
    assert.ok(b && b.width > 32 && b.height > 32, 'missing touch button ' + code)
    const point = { x: b.x + b.width / 2, y: b.y + b.height / 2, id: 2 }
    await input.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    try {
      await wait(expect)
    } finally {
      await input.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await wait(c => !window.absheron.keys.has(c), code)
  }
  async function compare(label) {
    for (const [width, height] of [
      [390, 844],
      [360, 640],
      [844, 390],
      [667, 375],
      [1024, 768],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(190)
      await shot(label + '-' + width)
      const failures = await p.evaluate(() => {
        const issues = []
        for (const button of document.querySelectorAll(
          '.touchpad button,.touchact button,.touch-mode button,.map-actions button,.map-exit button,.map-zoom button,.quick button',
        )) {
          const b = button.getBoundingClientRect()
          if (!b.width || getComputedStyle(button).visibility === 'hidden') continue
          const center = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)
          if (
            b.x < -0.5 ||
            b.y < -0.5 ||
            b.right > innerWidth + 0.5 ||
            b.bottom > innerHeight + 0.5 ||
            !button.contains(center)
          )
            issues.push([
              button.outerHTML.slice(0, 74),
              [b.x, b.y, b.width, b.height],
              center?.tagName,
              center?.className,
            ])
        }
        return issues
      })
      assert.deepEqual(failures, [], label + ' ' + width + ' clipped or occluded ' + JSON.stringify(failures))
    }
  }
  await compare('flight')
  await hold('KeyR', () => window.absheron.journey.data.accomplished.length > 0)
  await p.tap('[data-game=KeyM]')
  await wait(() => window.absheron.mapT === 1)
  await p.tap('.pin[data-site=village]')
  await compare('village')
  await p.tap('[data-game=ovdan]')
  await wait(() => !window.absheron.mapT)
  await compare('stairs')
  await hold('KeyW', () => window.absheron.flight.pos.z - window.absheron.cistern.z < -3.76)
  await shot('basin')
  await hold('KeyS', () => window.absheron.flight.pos.z - window.absheron.cistern.z > 9)
  await p.tap('[data-game=KeyF]:visible')
  await wait(() => !window.absheron.flight.foot)
  await p.tap('[data-game=KeyM]')
  await wait(() => window.absheron.mapT === 1)
  await p.tap('.pin[data-site=sea]')
  await compare('sea')
  await p.tap('[data-game=KeyT]')
  await wait(() => !window.absheron.mapT && window.absheron.race.active)
  await compare('race')
  await wait(() => window.absheron.race.racing)
  await hold('ShiftLeft', () => window.absheron.race.passed >= 1)
  await shot('chase')
  await p.tap('[data-game=KeyT]')
  await wait(() => !window.absheron.race.active)
  assert.deepEqual(errors, [])
  console.log(
    'OK • touch fire, map actions, walk, recover, take-off, race and exit • five phone and tablet layouts',
  )
} finally {
  await browser?.close()
  await server.close()
}
