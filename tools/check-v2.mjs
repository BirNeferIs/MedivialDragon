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
const out = 'tmp/accept-' + (gl ? 'gl' : 'gpu')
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
  const fire = async (ms = 235) => {
    await p.keyboard.down('r')
    await p.waitForTimeout(ms)
    await p.keyboard.up('r')
  }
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
  const go = async name => {
    await p.click('.pin[data-site="' + name + '"]', { timeout: 5000 })
    await p.click('[data-game=travel]')
    await wait(() => !window.absheron.mapT)
    await p.waitForTimeout(240)
  }
  const phase = (kind, stage) =>
    wait(
      ([type, value]) => {
        const g = window.absheron
        return g.realm.collision.list.some(
          b => b.kind === type && g.combat.combustion.status(b)?.phase === value,
        )
      },
      [kind, stage],
    )
  const diagnostics = () =>
    p.evaluate(() => {
      const g = window.absheron
      if (!g) return null
      const c = g.combat
      return [
        g.mode,
        g.flight.pos.toArray(),
        c.target.toArray(),
        c.aimBuilding?.kind,
        c.aimActor?.kind,
        g.mouse.toArray(),
        g.realm.collision.list.map(b => [b.kind, c.combustion.status(b)?.phase]).filter(v => v[1]),
      ]
    })
  try {
    await p.goto(server.resolvedUrls.local[0] + (gl ? '?webgl' : ''), { waitUntil: 'networkidle' })
    await p.evaluate(() => document.fonts.ready)
    await shot('ignis')
    await p.click('[data-element=ice]')
    await p.waitForTimeout(700)
    await shot('glacies')
    await p.click('[data-element=fire]')
    await play()
    await map()
    await shot('map')
    for (const [width, height] of [
      [390, 844],
      [667, 375],
      [1280, 720],
      [1440, 900],
    ]) {
      await p.setViewportSize({ width, height })
      await wait(() => window.absheron.hud.layoutKey.startsWith(innerWidth + '/' + innerHeight + '/'))
      await p.evaluate(() => new Promise(requestAnimationFrame))
      const failures = await p.evaluate(() => {
        const issues = []
        for (const pin of document.querySelectorAll('.pin')) {
          const box = pin.getBoundingClientRect()
          if (
            document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.closest('.pin') !==
            pin
          )
            issues.push(
              pin.id +
                ' ' +
                Math.round(box.left) +
                ' ' +
                Math.round(box.top) +
                ' ' +
                document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)?.tagName,
            )
        }
        return issues
      })
      assert.deepEqual(failures, [], 'unreachable pins at ' + width + 'px: ' + failures)
    }
    await tap('h')
    await p.waitForSelector('#atlas.relief')
    await shot('relief')
    await p.mouse.move(854, 429)
    await p.mouse.wheel(0, -120)
    await wait(() => window.absheron.atlas.zoom > 1)
    const x = await p.evaluate(() => window.absheron.atlas.x)
    await p.mouse.down()
    await p.mouse.move(678, 471, { steps: 9 })
    await p.mouse.up()
    assert.ok((await p.evaluate(() => window.absheron.atlas.x)) > x)
    assert.equal(await p.evaluate(() => window.absheron.waypoint), null)
    await p.click('#toggle-pins')
    await p.waitForSelector('#pin-balaxani')
    await p.click('[data-game=Equal]')
    await p.waitForTimeout(210)
    await shot('zoom')
    await tap('0')
    await wait(() => window.absheron.atlas.min)
    assert.ok(await p.evaluate(() => window.absheron.cam.position.y === 6000))
    console.log('OK • atlas pins, relief, zoom, pan, height')
    await go('village')
    assert.equal(await p.evaluate(() => window.absheron.combat.aimBuilding?.kind), 'house')
    await shot('village')
    await fire()
    await phase('house', 'char')
    await shot('char')
    await phase('house', 'glow')
    await p.waitForTimeout(1350)
    await shot('glow')
    await phase('house', 'collapse')
    await p.waitForTimeout(735)
    await shot('collapse')
    await phase('house', 'ash')
    await p.waitForTimeout(1060)
    await shot('ash')
    const id = await p.evaluate(() =>
      window.absheron.realm.collision.list.findIndex(b => b.kind === 'house' && b.broken),
    )
    assert.ok(id >= 0)
    console.log('OK • char → glow → collapse → ash')
    await map()
    await go('silk')
    assert.equal(await p.evaluate(() => window.absheron.combat.aimBuilding?.kind), 'caravanserai')
    await fire()
    await phase('caravanserai', 'char')
    await tap('q')
    await fire(550)
    await wait(() => {
      const c = window.absheron.combat
      return c.mist.some(v => v.ttl > 0 && v.point.distanceTo(c.target) < 6)
    })
    await shot('quench')
    assert.ok(
      await p.evaluate(() => {
        const g = window.absheron
        const b = g.realm.collision.list.find(b => b.kind === 'caravanserai')
        return !b.broken && g.combat.combustion.status(b) === null
      }),
    )
    await tap('Escape')
    await p.click('[data-action=home]')
    await p.reload({ waitUntil: 'networkidle' })
    await play()
    assert.ok(await p.evaluate(id => window.absheron.realm.collision.list[id].broken, id))
    await map()
    await p.click('.pin[data-site="village"]')
    await p.click('[data-game=ovdan]')
    await wait(() => !window.absheron.mapT)
    await p.waitForTimeout(410)
    await shot('entrance')
    await p.keyboard.down('w')
    await wait(() => window.absheron.flight.pos.z - window.absheron.cistern.z < 4.2)
    await p.keyboard.up('w')
    await shot('steps')
    await p.keyboard.down('w')
    await wait(() => window.absheron.flight.pos.z - window.absheron.cistern.z < -3.8)
    await p.keyboard.up('w')
    await p.waitForTimeout(450)
    await shot('basin')
    for (const input of ['f', 'v']) {
      await tap(input)
      assert.ok(await p.evaluate(() => window.absheron.flight.foot && window.absheron.flight.rider))
    }
    const testBasin = () =>
      p.evaluate(() => {
        const g = window.absheron
        return (
          g.flight.foot && g.flight.pos.y < g.cistern.y - 3.3 && g.flight.hp === 100 && g.flight.energy === 100
        )
      })
    assert.ok(await testBasin())
    await map()
    await tap('m')
    await wait(() => !window.absheron.mapT)
    assert.ok(await testBasin())
    await tap('Escape')
    await p.click('[data-action=home]')
    await p.reload({ waitUntil: 'networkidle' })
    await play()
    assert.ok(await testBasin())
    const reverse = await p.locator('#context [data-held=KeyS]').boundingBox()
    assert.ok(reverse)
    await p.mouse.move(reverse.x + reverse.width / 2, reverse.y + reverse.height / 2)
    await p.mouse.down()
    await wait(() => window.absheron.flight.pos.z - window.absheron.cistern.z > 12.6)
    await p.mouse.up()
    await wait(() => !window.absheron.keys.has('KeyS'))
    await tap('f')
    await wait(() => !window.absheron.flight.foot)
    await shot('exit')
    assert.deepEqual(errors, [])
    console.log('OK • ovdan stairs, spring, map, resume and take-off •', gl ? 'WebGL2' : 'WebGPU')
    for (const [site, type] of [
      ['village', 'house'],
      ['silk', 'caravanserai'],
    ]) {
      await map()
      await p.click('.pin[data-site="' + site + '"]')
      await p.waitForTimeout(210)
      await shot('map-' + site)
      await p.click('[data-game=walk]')
      await wait(() => !window.absheron.mapT)
      await p.waitForTimeout(220)
      await shot(type + '-door')
      assert.equal(await p.evaluate(() => window.absheron.room.kind), type)
      await p.keyboard.down('w')
      await wait(
        () =>
          window.absheron.flight.pos.z - window.absheron.room.z <
          (window.absheron.room.kind === 'house' ? 4.1 : 18.6),
      )
      await p.keyboard.up('w')
      await shot(type + '-arch')
      await p.keyboard.down('w')
      await wait(
        () =>
          window.absheron.flight.pos.z - window.absheron.room.z <
          (window.absheron.room.kind === 'house' ? -1.33 : 6),
      )
      await p.keyboard.up('w')
      await shot(type + '-inside')
      const pos = await p.evaluate(() => window.absheron.flight.pos.toArray())
      await map()
      await tap('m')
      await wait(() => !window.absheron.mapT)
      assert.deepEqual(await p.evaluate(() => window.absheron.flight.pos.toArray()), pos)
      await p.keyboard.down('s')
      await wait(
        () =>
          window.absheron.flight.pos.z - window.absheron.room.z >
          (window.absheron.room.kind === 'house' ? 9 : 25),
      )
      await p.keyboard.up('s')
      await tap('f')
      await wait(() => !window.absheron.flight.foot)
      assert.deepEqual(errors, [])
      console.log('OK • walk through', type, 'enter + map + return + exit', gl ? 'WebGL2' : 'WebGPU')
    }
    console.log(
      'OK • steam extinguishes, surviving building and ruins persist on reload •',
      gl ? 'WebGL2' : 'WebGPU',
    )
  } catch (e) {
    console.error('V2 failure', await diagnostics(), errors.slice(0, 3))
    await shot('failure')
    throw e
  }
} finally {
  await browser?.close()
  await server.close()
}
