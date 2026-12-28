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
  p.on('pageerror', e => problems.push(e.message))
  await p.addInitScript(() =>
    localStorage.setItem('absheron-v1-journey', JSON.stringify({ shards: 6, accomplished: ['burn', 'shock'] })),
  )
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
  for (const [width, height] of screens) {
    await p.setViewportSize({ width, height })
    for (const lang of languages) {
      await p.selectOption('[data-option=lang]', lang)
      await p.evaluate(() => document.fonts.ready)
      const issues = await p.evaluate(() => {
        const nodes = [
          ...document.querySelectorAll('.selector,.actions button,.toolbar,.title-menu h1,.subtitle'),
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
        return issues
      })
      if (issues.length) problems.push([width, height, lang, ...issues])
      if (lang === 'az' || (lang === 'ru' && width === 375))
        await p.screenshot({ path: 'tmp/menu/' + lang + width + '.jpg', quality: 85 })
      if (width === 1280 || width === 375) {
        for (const action of ['controls', 'settings']) {
          await p.locator('[data-action=' + action + ']').click({ timeout: 2500 })
          const panel = p.locator('.modal')
          const overflow = await panel.evaluate(n => n.scrollWidth - n.clientWidth)
          if (overflow > 2) problems.push([width, height, lang, action, 'horizontal overflow', overflow])
          await p.keyboard.press('Escape')
        }
      }
    }
  }
  console.log('Menu issues:', problems.length, problems.slice(0, 9))
  assert.equal(problems.length, 0)
  console.log('OK', screens.length * languages.length, 'title layouts and 28 dialogs')
} finally {
  await browser?.close()
  await server.close()
}
