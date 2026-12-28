// Real inputs and fresh local browser storage. Debug state is read for assertions only.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'

const webgl = process.argv.includes('--webgl')
const server = await createServer({
  logLevel: 'error',
  server: { port: 0, host: '127.0.0.1', watch: null, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', e => errors.push(e.stack))
  page.on('console', e => {
    if (e.type() === 'error') errors.push(e.text())
  })
  const output = 'tmp/check-' + (webgl ? 'gl' : 'gpu')
  await mkdir(output, { recursive: true })
  const shot = name => page.screenshot({ path: output + '/' + name + '.jpg', quality: 91 })
  const wait = fn => page.waitForFunction(fn, undefined, { timeout: 12000 })
  const tap = k => page.keyboard.press(k)
  const hold = async (k, ms) => {
    await page.keyboard.down(k)
    await page.waitForTimeout(ms)
    await page.keyboard.up(k)
  }
  const action = id => page.click('[data-action="' + id + '"]')
  const milestone = async event => {
    await page.waitForFunction(e => window.absheron.journey.data.accomplished.includes(e), event, {
      timeout: 4500,
    })
    console.log('OK', event)
  }
  const travel = async site => {
    await tap('m')
    await wait(() => window.absheron.mapT === 1)
    if (site === 'ramana') await shot('map')
    await page.click('.pin[data-site="' + site + '"]')
    await page.click('[data-game=travel]')
    await wait(() => window.absheron.mapT === 0)
  }
  try {
    await page.goto(server.resolvedUrls.local[0] + (webgl ? '?webgl' : ''), { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await shot('title')
    await action('switch')
    await page.waitForTimeout(720)
    await shot('glacies')
    await action('switch')
    await action('settings')
    await page.selectOption('[data-option=lang]', 'en')
    assert.equal(await page.getAttribute('html', 'lang'), 'en')
    await page.selectOption('[data-option=lang]', 'az')
    await action('back')
    await action('controls')
    await shot('controls')
    await tap('Escape')
    await action('start')
    await page.waitForSelector('.hud,.error .modal', { timeout: 60000 })
    assert.deepEqual(errors, [])
    await wait(() => window.absheron.ready)
    await page.waitForTimeout(1300)
    await shot('flight')
    await page.keyboard.down('r')
    await milestone('burn')
    await page.waitForTimeout(1250)
    await shot('fire')
    await page.keyboard.up('r')
    await tap('q')
    await hold('r', 550)
    await milestone('shock')
    await shot('ice')
    await tap('v')
    await page.waitForTimeout(480)
    await shot('rider')
    await tap('e')
    await wait(() => window.absheron.flight.grounded)
    await tap('f')
    await wait(() => window.absheron.flight.foot)
    await hold('w', 600)
    await shot('foot')
    await hold('z', 270)
    await tap('f')
    await wait(() => !window.absheron.flight.foot)
    await tap('v')
    await tap('p')
    const frozen = await page.evaluate(() => window.absheron.time)
    await hold('d', 270)
    assert.equal(frozen, await page.evaluate(() => window.absheron.time))
    const download = page.waitForEvent('download', { timeout: 5000 })
    await tap('Enter')
    await (await download).saveAs(output + '/photo.png')
    await tap('p')
    await tap('Escape')
    await page.waitForSelector('.pause.modal')
    assert.ok(
      await page.evaluate(() => {
        const r = document.querySelector('.pause.modal').getBoundingClientRect()
        return (
          Math.abs(r.left + r.right - innerWidth) < 2 &&
          document.querySelector('canvas').clientWidth === innerWidth
        )
      }),
    )
    await shot('pause')
    await action('settings')
    await page.check('[data-option=stats]')
    await action('back')
    await action('back')
    await travel('ramana')
    await shot('ramana')
    await tap('e')
    await wait(() => window.absheron.flight.grounded)
    await tap('x')
    await milestone('rampart')
    await shot('perch')
    await travel('sea')
    await shot('sea')
    await hold('r', 700)
    await milestone('ship')
    await tap('q')
    await hold('r', 610)
    await milestone('steam')
    await shot('steam')
    await travel('palace')
    await shot('palace')
    await page.keyboard.down('w')
    await wait(() => {
      const g = window.absheron
      const p = g.realm.collision.list.find(b => b.site === 'palace')
      return Math.hypot(g.flight.pos.z - p.z - 74, g.flight.pos.y - p.y - 10) < 28
    })
    await page.keyboard.up('w')
    await tap('x')
    await milestone('gate')
    await shot('gate')
    await travel('lair')
    await shot('lair')
    await tap('b')
    await page.click('[data-buy=plasma]')
    await milestone('upgrade')
    await shot('upgrade')
    await tap('b')
    await tap('n')
    await travel('yanardag')
    await shot('night')
    await tap('Escape')
    await action('home')
    const savedPosition = await page.evaluate(() => window.absheron.flight.pos.toArray())
    await page.reload({ waitUntil: 'networkidle' })
    await action('start')
    await page.waitForSelector('.hud', { timeout: 60000 })
    assert.equal(await page.evaluate(() => window.absheron.journey.step), -1)
    assert.equal(await page.evaluate(() => window.absheron.journey.data.plasma), 1)
    assert.deepEqual(await page.evaluate(() => window.absheron.flight.pos.toArray()), savedPosition)
    assert.equal(
      await page.evaluate(() => window.absheron.realm.collision.list.find(b => b.site === 'palace').broken),
      true,
    )
    await tap('Escape')
    await action('home')
    await action('new')
    await action('back')
    await action('new')
    await action('confirm')
    await page.waitForSelector('.hud')
    assert.equal(await page.evaluate(() => window.absheron.journey.step), 0)
    assert.equal(await page.evaluate(() => window.absheron.realm.collision.list.every(b => !b.broken)), true)
    assert.equal(
      await page.evaluate(() =>
        window.absheron.realm.life.actors.every(a => !a.dead && !a.frozen && !a.burning),
      ),
      true,
    )
    assert.equal(await page.evaluate(() => window.absheron.combat.patches.length), 0)
    await hold('r', 420)
    await milestone('burn')
    assert.deepEqual(errors, [])
    console.log(
      'OK • full quest, controls, rider, photo, checkpoint, reload, restart and ' +
        (await page.evaluate(() => (window.absheron.gpu ? 'WebGPU' : 'WebGL 2'))),
    )
  } catch (e) {
    await shot('failed')
    console.error(errors.slice(0, 3))
    console.error(
      await page.evaluate(() => {
        const g = window.absheron
        return {
          text: document.body.innerText,
          pos: g?.flight.pos,
          mode: g?.mode,
          aim: g?.combat.target,
          task: g?.journey.data,
        }
      }),
    )
    throw e
  }
} finally {
  await browser?.close()
  await server.close()
}
