import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const b = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
const gl = process.argv.includes('--webgl')
const out = gl ? 'tmp/portable-gl' : 'tmp/portable'
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 }, offline: true })
  await mkdir(out, { recursive: true })
  const errors = []
  p.on('request', r => {
    if (/^https?:/.test(r.url())) errors.push('external ' + r.url().slice(0, 90))
  })
  p.on('pageerror', e => errors.push(e.message.slice(0, 240)))
  p.on('console', m => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  const url = pathToFileURL(resolve('dist/Ignis-Glacies.html'))
  if (gl) url.search = 'webgl'
  await p.goto(url.href)
  await p.waitForSelector('[data-action=start]', { timeout: 6000 })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: out + '/title.jpg' })
  await p.click('[data-action=settings]')
  await p.check('[data-option=stats]')
  await p.click('[data-action=back]')
  await p.click('[data-element=ice]')
  await p.click('[data-action=start]')
  await p.waitForSelector('.hud,.error .modal', { timeout: 50000 })
  assert.deepEqual(errors, [])
  const stats = await p.locator('#performance').innerText()
  assert.match(stats, gl ? /WebGL 2/ : /WebGPU|WebGL 2/)
  assert.match(await p.locator('#guide').innerText(), /Q .*Ignis/)
  await p.keyboard.press('q')
  await p.waitForFunction(() => document.getElementById('beast')?.textContent === 'Ignis')
  assert.doesNotMatch(await p.locator('#guide').innerText(), /Q .*Ignis/)
  await p.keyboard.down('r')
  await p.waitForTimeout(1300)
  await p.keyboard.up('r')
  await p.screenshot({ path: out + '/play.jpg' })
  assert.deepEqual(errors, [])
  assert.match(await p.locator('#story').innerText(), /2 \/ 7/)
  await p.keyboard.press('m')
  await p.waitForFunction(() => document.getElementById('height')?.innerText.includes('6000'))
  await p.click('.pin[data-site=bridge]')
  await p.click('[data-game=travel]')
  await p.waitForTimeout(1800)
  await p.keyboard.down('Shift')
  await p.waitForFunction(() => parseInt(document.getElementById('speed')?.innerText) > 300)
  await p.keyboard.up('Shift')
  await p.keyboard.press('t')
  await p.waitForSelector('#r-count')
  await p.waitForTimeout(540)
  await p.screenshot({ path: out + '/race.jpg' })
  await p.keyboard.down('Shift')
  await p.waitForFunction(() => document.getElementById('r-gates')?.textContent === '1 / 13', null, {
    timeout: 15000,
  })
  await p.keyboard.up('Shift')
  await p.keyboard.press('t')
  await p.waitForSelector('#story')
  await p.keyboard.press('Escape')
  await p.waitForSelector('.pause.modal')
  assert.deepEqual(errors, [])
  console.log(
    'Offline Chrome file:// • ' +
      (stats.includes('WebGPU') ? 'WebGPU' : 'WebGL 2') +
      ' • dragon selection, flight, fire, map, fast travel, race gate, return to quest and pause passed. No network requests.',
  )
} finally {
  await b.close()
}
