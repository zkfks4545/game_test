// tools/units.html(유닛 애니메이션 모음)을 서버 없이 파일만 열어도 보이는 한 장짜리 HTML로 만든다.
// 이미지는 data URI로, 스크립트는 HTML 안에 넣는다. 결과: tools/units-standalone.html
// 실행: node scripts/build-units-page.mjs   (스프라이트를 고친 뒤 다시 실행하면 갱신된다)
import { build } from 'vite'
import { readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'node_modules', '.units-standalone')

await build({
  root,
  configFile: false,
  logLevel: 'warn',
  base: './',
  build: {
    outDir,
    emptyOutDir: true,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: join(root, 'tools', 'units.html'),
      output: { codeSplitting: false },
    },
  },
})

let html = readFileSync(join(outDir, 'tools', 'units.html'), 'utf8')
const assets = join(outDir, 'assets')
const files = readdirSync(assets)
// <script type="module" src="./assets/xxx.js"> → 본문을 직접 넣는다
html = html.replace(/<script([^>]*?)\ssrc="(?:\.\.?\/)+assets\/([^"]+\.js)"([^>]*)><\/script>/g, (_, a, name, b) => {
  const code = readFileSync(join(assets, name), 'utf8').replace(/<\/script/gi, '<\\/script')
  return `<script${a}${b}>${code}</script>`
})
html = html.replace(/<link rel="stylesheet"[^>]*href="(?:\.\.?\/)+assets\/([^"]+\.css)"[^>]*>/g, (_, name) =>
  `<style>${readFileSync(join(assets, name), 'utf8')}</style>`)
const leftover = files.filter((f) => !f.endsWith('.js') && !f.endsWith('.css'))
if (leftover.length) console.warn('인라인되지 않은 파일:', leftover)

writeFileSync(join(root, 'tools', 'units-standalone.html'), html)
rmSync(outDir, { recursive: true, force: true })
console.log(`tools/units-standalone.html ${(html.length / 1024).toFixed(0)}KB`)
