// Run from the project root with `node tools/architecture.mjs`.
// Uses Chrome and the same LOD 0 meshes, flags and trim sheet as the game.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const bundle = await build({
  stdin: {
    contents: `import * as T from 'three/webgpu'
      import { buildStructure, animateStructures } from './src/architecture/index.ts'
      window.models = { T, buildStructure, animateStructures }`,
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  format: 'esm',
})

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  // Serve the bundle and the locally installed typefaces entirely in memory.
  await page.route('**/*', r =>
    r.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="az"></html>' }),
  )
  await page.goto('http://127.0.0.1/')
  await page.addScriptTag({ type: 'module', content: bundle.outputFiles[0].text })
  await page.waitForFunction(() => !!window.models)
  for (const [face, weight] of [
    ['serif', 400],
    ['sans', 500],
  ]) {
    for (const range of ['latin', 'latin-ext']) {
      const path = `node_modules/@fontsource/noto-${face}/files/noto-${face}-${range}-${weight}-normal.woff2`
      const data = (await readFile(path)).toString('base64')
      await page.evaluate(
        async ([face, data]) => {
          const font = await new FontFace('noto-' + face, 'url(data:font/woff2;base64,' + data + ')').load()
          document.fonts.add(font)
        },
        [face, data],
      )
    }
  }
  await mkdir('docs', { recursive: true })
  const plates = await page.evaluate(renderSheets)
  for (const [index, plate] of plates.entries()) {
    const path = `docs/architecture-${index + 1}.webp`
    await writeFile(path, Buffer.from(plate.split(',')[1], 'base64'))
    console.log(path)
  }
} finally {
  await browser.close()
}

async function renderSheets() {
  const { T, buildStructure, animateStructures } = window.models
  const models = [
    ['palace', 'safavid', 'Şirvanşahlar', 'sarayı', 'palace'],
    ['square', 'shirvan', 'Mərdəkan', 'Dördkünc qala', 'mardakan'],
    ['round', 'atabeg', 'Mərdəkan', 'Dairəvi qala', 'mardakanRound'],
    ['house', 'shirvan', 'Yastı damlı', 'əhəngdaşı ev'],
    ['caravanserai', 'atabeg', 'İpək Yolu', 'karvansarası'],
    ['ovdan', 'shirvan', 'Yeraltı ovdan', 'və su quyusu'],
    ['forge', 'shirvan', 'Dəmirçi və silah', 'emalatxanası'],
    ['market', 'shirvan', 'Şərq bazarı və', 'kətan köşklər'],
    ['bridge', 'shirvan', 'Beştağlı', 'daş körpü'],
    ['mill', 'shirvan', 'Kənd evi və', 'su dəyirmanı'],
    ['city', 'shirvan', 'İçərişəhər', 'Qoşa Qala qapısı', 'baki'],
    ['maiden', 'shirvan', 'Bakı', 'Qız qalası', 'maiden'],
    ['temple', 'shirvan', 'Suraxanı', 'Atəşgah', 'ateshgah'],
    ['square', 'shirvan', 'Ramana', 'qalası', 'ramana'],
    ['round', 'atabeg', 'Nardaran', 'qalası', 'nardaran'],
  ]
  const views = [
    ['Ön', 0, 0, 1],
    ['Arxa', 0, 0, -1],
    ['Sol', -1, 0, 0],
    ['Sağ', 1, 0, 0],
    ['Yuxarıdan', 0, 1, 0],
  ]
  const width = 3600,
    height = 2400,
    left = 490,
    top = 284
  const dx = 604,
    dy = 402,
    frameW = 568,
    frameH = 315
  const ink = '#202d31',
    copper = '#874731',
    border = '#b7ac98'
  const renderer = new T.WebGPURenderer({ alpha: true, antialias: true, forceWebGL: true })
  await renderer.init()
  renderer.setSize(frameW * 2, frameH * 2, false)
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06
  const scene = new T.Scene()
  const key = new T.DirectionalLight(0xffe3ba, 2.65)
  key.castShadow = true
  key.shadow.mapSize.setScalar(2048)
  key.shadow.bias = -0.00025
  scene.add(key, key.target, new T.HemisphereLight(0xf6f5ff, 0xffddc5, 1.55))
  const page = document.createElement('canvas')
  page.width = width
  page.height = height
  const c = page.getContext('2d')
  const label = (x, y, text, size, color = ink, align = 'left', face = 'sans') => {
    c.fillStyle = color
    c.textAlign = align
    c.font = size + 'px noto-' + face + ', sans-serif'
    c.fillText(text, x, y)
  }
  const line = (x1, y1, x2, y2, color = border, w = 1.2) => {
    c.beginPath()
    c.moveTo(x1, y1)
    c.lineTo(x2, y2)
    c.strokeStyle = color
    c.lineWidth = w
    c.stroke()
  }
  function header(n) {
    c.fillStyle = '#faf7ef'
    c.fillRect(0, 0, width, height)
    c.letterSpacing = '6px'
    label(95, 77, 'IGNIS & GLACIES', 30, copper)
    label(width - 90, 77, `0${n + 1}   /   03`, 30, copper, 'right')
    c.letterSpacing = '0px'
    label(90, 176, 'Abşeron memarlığı', 82, ink, 'left', 'serif')
    label(width - 90, 161, 'Orta əsr tikililərinin ortoqrafik görünüşləri', 38, ink, 'right', 'serif')
    line(90, 202, width - 90, 202, copper, 3)
    label(96, 259, 'Tikili', 35, copper)
    views.forEach(([name], i) => label(left + dx * (i + 0.5), 259, name, 35, copper, 'center'))
    line(90, top, width - 90, top, ink, 2)
    for (let i = 0; i < 5; i++) line(left + i * dx, top, left + i * dx, top + dy * 5)
    label(90, height - 44, 'Miqyas hər görünüş üçün ayrıca göstərilir.', 27)
    label(width - 90, height - 44, '15 tikili   ×   5 görünüş', 27, copper, 'right')
  }
  function scale(x, y, ratio) {
    const distance = [100, 50, 25, 20, 10, 5, 2, 1].find(s => s * ratio < 173)
    const span = distance * ratio
    const start = x - (span + 75) / 2
    line(start, y, start + span, y, ink, 3)
    for (let i = 0; i <= 4; i++) {
      const px = start + (i * span) / 4
      line(px, y - (i % 2 ? 4 : 8), px, y + 6, ink, 2)
    }
    label(start + span + 16, y + 8, distance + ' m', 22)
  }
  // Render a single orthographic view. The construction grid sits behind the
  // transparent viewport. No text or scale graphics are baked into the models.
  function draw(origin, box, row, col) {
    const [, a, b, d] = views[col]
    const x = left + dx * col + (dx - frameW) / 2,
      y = top + dy * row + 15
    const plan = col === 4,
      side = col === 2 || col === 3
    const w = side ? box.z : box.x,
      h = plan ? box.z : box.y
    const ratio = Math.min((frameW - 28) / w, (frameH - 19) / h)
    const hw = frameW / (2 * ratio),
      hh = frameH / (2 * ratio)
    const span = box.length()
    const eye = new T.OrthographicCamera(-hw, hw, hh, -hh, 0.05, span * 5)
    eye.position
      .set(a, b, d)
      .multiplyScalar(span * 2)
      .add(origin)
    if (plan) eye.up.set(0, 0, -1)
    eye.lookAt(origin)
    key.position.set(-0.54 * d - 0.39 * b + 0.94 * a, 1.34, 0.57 * a + 0.94 * d + 0.63 * b)
    key.position.multiplyScalar(span * 2).add(origin)
    key.target.position.copy(origin)
    Object.assign(key.shadow.camera, {
      left: -0.6 * span,
      right: 0.6 * span,
      top: 0.6 * span,
      bottom: -0.6 * span,
      near: 0.05,
      far: span * 6,
    })
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.normalBias = 0.00077 * span
    renderer.render(scene, eye)
    for (let i = -5; i <= 5; i++) {
      const px = x + frameW / 2 + 51 * i,
        py = y + frameH / 2 + 51 * i
      line(px, y + 5, px, y + frameH - 5, '#e6e1d7', 1)
      if (Math.abs(i) < 3) line(x + 12, py, x + frameW - 12, py, '#e6e1d7', 1)
    }
    // The game meshes include buried foundation skirts to cover slopes.
    // Project the finished elevation above the terrain datum for this plate.
    const bottom = plan ? frameH : (frameH + h * ratio) * 0.5
    c.drawImage(renderer.domElement, 0, 0, frameW * 2, bottom * 2, x, y, frameW, bottom)
    if (!plan) {
      const half = w * ratio * 0.5 + 9
      line(x + frameW * 0.5 - half, y + bottom, x + frameW * 0.5 + half, y + bottom, '#746449')
    }
    scale(x + frameW / 2, y + frameH + 35, ratio)
  }
  const sheets = []
  for (let p = 0; p < 3; p++) {
    header(p)
    for (let row = 0; row < 5; row++) {
      const n = p * 5 + row
      const [kind, flag, head, tail, site] = models[n]
      const y = top + dy * row
      label(96, y + 135, String(n + 1).padStart(2, '0'), 51, copper, 'left', 'serif')
      line(96, y + 164, 165, y + 164, copper, 2)
      label(96, y + 224, head, 37, ink, 'left', 'serif')
      label(96, y + 275, tail, 37, ink, 'left', 'serif')
      line(90, y + dy, width - 90, y + dy, row === 4 ? ink : border, row === 4 ? 2 : 1.2)
      const group = buildStructure(kind, flag, site)
      group.getObjectByName('architecture-lod').autoUpdate = false
      animateStructures(1.6)
      scene.add(group)
      group.updateMatrixWorld()
      const box = new T.Box3()
      group.traverseVisible(o => {
        if (o.isMesh) box.expandByObject(o, true)
      })
      box.min.y = Math.max(0, box.min.y)
      const center = box.getCenter(new T.Vector3()),
        size = box.getSize(new T.Vector3())
      if (box.isEmpty() || !Number.isFinite(size.length())) throw new Error('Invalid bounds for ' + kind)
      for (let i = 0; i < 5; i++) draw(center, size, row, i)
      scene.remove(group)
    }
    sheets.push(page.toDataURL('image/webp', 0.947))
  }
  renderer.dispose()
  return sheets
}
