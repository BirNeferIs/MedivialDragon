// Build a self-contained, file:// friendly page. The regular Vite build keeps split assets.
import { build } from 'vite'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const resource = async (file, mime) =>
  'data:' + mime + ';base64,' + (await readFile('public/' + file)).toString('base64')
const music = await resource('khazri.mp3', 'audio/mpeg')
const output = await build({
  configFile: false,
  base: './',
  logLevel: 'error',
  define: { 'import.meta.env.VITE_SCORE_URI': JSON.stringify(music) },
  build: {
    target: 'es2022',
    write: false,
    cssCodeSplit: false,
    assetsInlineLimit: 16000000,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})
const js = output.output.find(o => o.type === 'chunk' && o.isEntry).code
let css = output.output.find(o => o.fileName.endsWith('.css')).source
for (const name of ['ignis.png', 'glacies.png']) {
  const data = await resource(name, 'image/png')
  css = css
    .replaceAll('../' + name, data)
    .replaceAll('./' + name, data)
    .replaceAll('/' + name, data)
}
if (!css.includes('data:image/png;base64')) throw Error('Missing key art')
const licenses = await Promise.all(
  ['three', '@fontsource/cinzel', '@fontsource/noto-serif', '@fontsource/noto-sans'].map(
    async p => p + '\n' + (await readFile('node_modules/' + p + '/LICENSE', 'utf8')),
  ),
)
licenses.push(await readFile('public/MAP-CREDITS.txt', 'utf8'))
const html = (await readFile('index.html', 'utf8'))
  .replace('/sigil.svg', await resource('sigil.svg', 'image/svg+xml'))
  .replace(/<link rel="preload".*?>/, '')
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    /<script .*?><\/script>/,
    () => '<script type="module">' + js.replaceAll(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(
    '</body>',
    () =>
      '<template id="licenses">' +
      licenses.join('\n\n').replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</template></body>',
  )
await mkdir('dist', { recursive: true })
await writeFile('dist/THIRD-PARTY.txt', licenses.join('\n\n'))
await writeFile('dist/Ignis-Glacies.html', html)
console.log('dist/Ignis-Glacies.html • ' + (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB')
