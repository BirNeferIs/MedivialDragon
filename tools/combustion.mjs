import { mkdir, writeFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { chromium } from 'playwright'
const kind = process.argv.includes('--inn') ? 'caravanserai' : 'house'
const program = await build({
  stdin: {
    contents: `import * as T from 'three/webgpu'
import {buildStructure} from './src/architecture'
import {ruin} from './src/combustion/rubble'
import {Combustion} from './src/combustion'
import {Effects} from './src/effects'
window.bundle={T,Combustion,buildStructure,ruin,Effects}`,
    resolveDir: process.cwd(),
  },
  format: 'esm',
  bundle: true,
  write: false,
})
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } })
  page.on('pageerror', e => console.error('ERR', e.message))
  page.on('console', m => console.log(m.type(), m.text().slice(0, 1300)))
  await page.route('**/*', r => r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html><html></html>' }))
  await page.goto('http://127.0.0.1/')
  await page.addScriptTag({ type: 'module', content: program.outputFiles[0].text })
  await page.waitForFunction(() => !!window.bundle)
  const data = await page.evaluate(
    async config => {
      const { T, buildStructure, Combustion, ruin, Effects } = window.bundle
      const renderer = new T.WebGPURenderer({ forceWebGL: config.gl, antialias: true })
      await renderer.init()
      console.log(renderer.backend.constructor.name)
      renderer.setSize(innerWidth, innerHeight)
      document.body.appendChild(renderer.domElement)
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = T.PCFShadowMap
      renderer.toneMapping = T.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.15
      const s = new T.Scene()
      s.background = new T.Color(0xb0c6d9)
      const sky = new T.HemisphereLight(0xc8dbff, 0xffddbc, 0.97)
      const sun = new T.DirectionalLight(0xffe3bb, 2.38)
      sun.position.set(-25, 38, 12)
      sun.castShadow = true
      sun.shadow.mapSize.set(1024, 1024)
      Object.assign(sun.shadow.camera, { left: -44, right: 44, bottom: -44, top: 44 })
      sun.shadow.bias = -0.00034
      s.add(sky, sun, sun.target)
      const cam = new T.PerspectiveCamera(46, innerWidth / innerHeight, 0.25, 300)
      const b = { kind: config.kind, x: 0, y: 0, z: 0, broken: false },
        big = b.kind === 'caravanserai'
      const pos = new T.Vector3(1.8, 4.25, 1.47)
      if (big) pos.set(4.8, 8, 23.1)
      cam.position.set(10, 10, 25).multiplyScalar(big ? 3.33 : 1)
      cam.lookAt(0, big ? 10 : 4, 0)
      const ground = new T.Mesh(new T.PlaneGeometry(320, 320), new T.MeshStandardMaterial({ color: 0xb39575 }))
      ground.rotation.x = -Math.PI / 2
      ground.receiveShadow = true
      s.add(ground)
      const g = buildStructure(b.kind, 'atabeg')
      s.add(g)
      const world = { collision: { list: [b], land: { floor: () => 0 } }, structures: new Map([[b, g]]) }
      const fx = new Effects(() => 0, !config.gl)
      if (fx) s.add(fx.root)
      const c = new Combustion(world, () => {
        b.broken = true
        g.getObjectByName('architecture-lod').visible = false
        g.add(ruin(big))
        fx?.burst('dust', new T.Vector3(pos.x, 0.21, pos.z), 1.1)
        fx?.patch('ash', new T.Vector3(pos.x, 0.21, pos.z), big ? 14 : 8)
      })
      s.add(c.root)
      const rep = c.root.getObjectByName('Prewarm · charring')
      rep.visible = true
      await renderer.compileAsync(s, cam)
      rep.visible = false
      const canvas = document.createElement('canvas')
      canvas.width = 1344
      canvas.height = 1890
      const ctx = canvas.getContext('2d')
      const frames = [0, 0.72, 1.85, 3.6, 5.85, 6.37, 6.88, 8, 10.1, 14]
      if (big) frames.splice(0, frames.length, 0, 1.2, 2.7, 6, 9.4, 10.4, 10.98, 11.9, 13, 17)
      let now = 0
      for (const [i, t] of frames.entries()) {
        const fires = []
        const begin = performance.now()
        let steps = 0
        while (now < t - 0.001) {
          const dt = Math.min(t - now, 0.016667)
          now += dt
          fires.length = 0
          c.update(dt, cam.position, fires)
          fx?.update(dt, now, cam.position, null, fires, 3)
          steps++
        }
        console.log(
          't',
          t,
          'cpu(ms)',
          Math.round((performance.now() - begin) * 10) / 10,
          'frames',
          steps,
          'phase',
          c.status(b)?.phase,
        )
        renderer.render(s, cam)
        await new Promise(resolve => requestAnimationFrame(resolve))
        renderer.render(s, cam)
        ctx.drawImage(renderer.domElement, (i % 2) * 672, Math.floor(i / 2) * 378, 672, 378)
        const phase =
          { char: 'Alışma', glow: 'Közərmə', collapse: 'Uçqun', ash: 'Kül' }[c.status(b)?.phase] ??
          'İlk görünüş'
        const x = (i % 2) * 672,
          y = Math.floor(i / 2) * 378
        ctx.fillStyle = '#0a141eda'
        ctx.fillRect(x + 14, y + 13, 186, 34)
        ctx.font = '16px Georgia,serif'
        ctx.fillStyle = '#f7e5bf'
        ctx.fillText(phase, x + 27, y + 36)
        ctx.font = 'bold 14px Arial,sans-serif'
        ctx.fillStyle = '#f4b961'
        ctx.fillText(t.toFixed(1) + ' s', x + 146, y + 35)
        if (!i) c.ignite(b, pos)
      }
      return canvas.toDataURL('image/jpeg', 0.9)
    },
    { gl: process.argv.includes('--gl'), kind },
  )
  await mkdir('docs', { recursive: true })
  await writeFile('docs/combustion-' + kind + '.jpg', Buffer.from(data.split(',')[1], 'base64'))
} finally {
  await browser.close()
}
