import { build } from 'esbuild'
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { Resvg } from '@resvg/resvg-js'
import { execFileSync } from 'node:child_process'

await mkdir('dist', { recursive: true })
const result = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  minify: true,
  write: false,
  outfile: 'index.js',
  target: ['safari16.4', 'chrome110'],
  define: { 'process.env.NODE_ENV': '"production"' },
  legalComments: 'inline',
  loader: { '.svg': 'dataurl', '.png': 'dataurl' },
})
const js = result.outputFiles.find((x) => x.path.endsWith('.js')).text.replaceAll(/<\/script/gi, '<\\/script')
const css = result.outputFiles.find((x) => x.path.endsWith('.css')).text
const notices = (
  await Promise.all(
    ['react', 'react-dom', 'scheduler', 'lucide-react'].map(
      async (name) => name + '\n' + (await readFile('node_modules/' + name + '/LICENSE', 'utf8')),
    ),
  )
)
  .join('\n\n')
  .replaceAll('-->', '-- >')
const brand = await readFile('art/brand.svg', 'utf8')
const icon = Buffer.from(brand).toString('base64')
await writeFile(
  'dist/index.html',
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>拼车账本</title><link rel="icon" href="data:image/svg+xml;base64,${icon}"><style>${css}</style></head>
<body><div id="root"><div class="loading">正在打开账本…</div></div><script>${js}</script><!--\n${notices}\n--></body></html>`,
)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
<defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#ebf2ff"/></linearGradient>
<filter id="shadow" x="-30%" y="-30%" width="160%" height="180%"><feDropShadow dx="0" dy="15" stdDeviation="18" flood-color="#0f2452" flood-opacity=".22"/></filter></defs>
<rect x="100" y="100" width="824" height="824" rx="186" filter="url(#shadow)" fill="url(#bg)"/>
<g transform="translate(176 176) scale(10.5)">${brand.slice(brand.indexOf('>') + 1, brand.indexOf('</svg>'))}</g></svg>`
function render(size) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng()
}
await writeFile('dist/icon.png', render(256))
if (process.platform === 'darwin') {
  const dir = 'dist/AppIcon.iconset'
  await mkdir(dir, { recursive: true })
  for (const s of [16, 32, 128, 256, 512])
    for (const n of [1, 2]) {
      await writeFile(`${dir}/icon_${s}x${s}${n === 2 ? '@2x' : ''}.png`, render(s * n))
    }
  execFileSync('iconutil', ['--convert', 'icns', '-o', 'AppIcon.icns', dir])
  await rm(dir, { recursive: true })
}
