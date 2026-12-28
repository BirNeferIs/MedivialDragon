// Verify every translation in real title and dialog layouts, including a returning player.
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { strict as assert } from 'node:assert'
import { mkdir } from 'node:fs/promises'
const server = await createServer({
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  const p = await browser.newPage({ reducedMotion: 'reduce' })
  const problems = []
  let dialogs = 0
  const checkPanel = async (action, lang, width, height) => {
    const panel = p.locator('.modal')
    const errors = await panel.evaluate(n => {
      const bounds = n.getBoundingClientRect()
      const fails = []
      if (n.scrollWidth - n.clientWidth > 2)
        fails.push('horizontal overflow: ' + (n.scrollWidth - n.clientWidth))
      if (
        Math.abs(bounds.left + bounds.right - innerWidth) > 2 ||
        Math.abs(bounds.top + bounds.bottom - innerHeight) > 2
      )
        fails.push('off-centre')
      if (bounds.left < 0 || bounds.top < 0 || bounds.right > innerWidth || bounds.bottom > innerHeight)
        fails.push('clipped panel')
      for (const node of [
        document.body,
        document.getElementById('ui'),
        document.getElementById('world'),
        n.closest('.shade'),
      ]) {
        if (node.clientWidth !== innerWidth || node.clientHeight !== innerHeight)
          fails.push((node.id || node.className) + ' does not cover viewport')
      }
      if (!n.contains(document.activeElement)) fails.push('lost focus')
      return fails
    })
    if (errors.length) problems.push([width, height, lang, action, ...errors])
    dialogs++
  }
  p.on('pageerror', e => problems.push(e.message))
  await p.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })
  const languages = await p.locator('[data-option=lang] option').evaluateAll(els => els.map(el => el.value))
  assert.equal(languages.length, 7)
  await mkdir('tmp/menu', { recursive: true })
  const screens = [
    [1440, 900],
    [1280, 720],
    [1024, 768],
    [844, 390],
    [667, 375],
    [390, 844],
    [375, 667],
    [360, 640],
  ]
  for (const returning of [false, true]) {
    if (returning) {
      await p.evaluate(() =>
        localStorage.setItem(
          'absheron-v1-journey',
          JSON.stringify({ shards: 6, accomplished: ['burn', 'shock'] }),
        ),
      )
      await p.reload({ waitUntil: 'networkidle' })
    }
    for (const [width, height] of screens) {
      await p.setViewportSize({ width, height })
      for (const lang of languages) {
        await p.selectOption('[data-option=lang]', lang)
        await p.evaluate(() => document.fonts.ready)
        if (!returning) await p.click('[data-action=switch]')
        assert.equal(await p.locator('.choice[aria-pressed=true]').count(), 1)
        assert.equal(await p.locator('[data-action=new]').count(), Number(returning))
        const issues = await p.evaluate(() => {
          const nodes = [
            ...document.querySelectorAll(
              '.selector,.actions button,.toolbar,.title-menu h1,.subtitle,.campaign',
            ),
          ].map(n => ({ name: n.className || n.tagName, r: n.getBoundingClientRect() }))
          const issues = []
          for (const [i, { name, r }] of nodes.entries()) {
            if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
              issues.push(name + ' clipped')
            for (const { name: other, r: b } of nodes.slice(i + 1)) {
              if (
                Math.min(r.right, b.right) > Math.max(r.left, b.left) + 2 &&
                Math.min(r.bottom, b.bottom) > Math.max(r.top, b.top) + 2
              )
                issues.push(name + ' overlaps ' + other)
            }
          }
          for (const el of document.querySelectorAll('.choice,.menu-row,.title-menu,.selector')) {
            if (el.scrollWidth > el.clientWidth + 3) issues.push(el.className + ' width')
          }
          return issues
        })
        if (issues.length) problems.push([width, height, lang, ...issues])
        if (lang === 'az' || (lang === 'ru' && width <= 375))
          await p.screenshot({
            path: 'tmp/menu/' + (returning ? '' : 'new-') + lang + width + '.jpg',
            quality: 85,
          })
        if (returning) {
          for (const action of ['controls', 'settings']) {
            await p.locator('[data-action=' + action + ']').click({ timeout: 2500 })
            await checkPanel(action, lang, width, height)
            if (lang === 'az' && [375, 1280].includes(width))
              await p.screenshot({
                path: 'tmp/menu/' + action + (width === 375 ? '-mobile' : '') + '.jpg',
                quality: 90,
              })
            await p.keyboard.press('Escape')
            assert.equal(await p.evaluate(() => document.activeElement.dataset.action), action)
          }
        }
      }
    }
  }
  await p.setViewportSize({ width: 1280, height: 720 })
  await p.click('[data-action=new]')
  await checkPanel('reset', 'ko', 1280, 720)
  assert.equal(await p.evaluate(() => document.activeElement.dataset.action), 'back')
  await p.keyboard.press('Tab')
  assert.equal(await p.evaluate(() => document.activeElement.dataset.action), 'confirm')
  await p.keyboard.press('Escape')
  await p.keyboard.press('ArrowDown')
  assert.equal(await p.evaluate(() => document.activeElement.dataset.action), 'controls')
  await p.keyboard.press('Enter')
  assert.equal(await p.locator('[role=dialog]').count(), 1)
  console.log('Menu issues:', problems.length, problems.slice(0, 9))
  assert.equal(problems.length, 0)
  console.log('OK', screens.length * languages.length * 2, 'title layouts and', dialogs, 'dialogs')
} finally {
  await browser?.close()
  await server.close()
}
