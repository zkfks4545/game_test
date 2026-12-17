// 뱀파이어 Rig 0-diff 원본 회귀 검증 + 전체 시트/FX PNG/GIF 내보내기 + _preview/vampire-rig HTML 뷰어 21F/7F 패리티 검증
// 실행 예: node --experimental-strip-types scripts/verify-vampire-rig.mjs
import { vampireAttackFxPoses, vampireRig } from '../src/art/vampire-rig.ts'
import { vampirePalette, vampireRows } from '../src/art/vampire-source.ts'
import { encodeGif, hexRgb, normHex, writePng } from './pixel-io.mjs'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const outDir = path.resolve(process.cwd(), '_preview/vampire-rig')
fs.mkdirSync(outDir, { recursive: true })

const { frameW, frameH, w, h, def } = vampireRig

// 1. Idle F1 vs 기준 시안(vampire-source.ts) 0-diff 회귀 검사
const f1 = vampireRig.render(def.animations[0].poses[0])
let idleDiffs = 0
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const ch = vampireRows[y][x]
  const srcCol = ch === '.' ? null : vampirePalette[CHARS.indexOf(ch)]
  const rigCol = f1[(y + def.pad.top) * frameW + (x + def.pad.left)]
  if ((srcCol ?? null)?.toLowerCase() !== (rigCol ?? null)?.toLowerCase()) idleDiffs++
}
console.log(`Idle F1 vs source pixel diffs: ${idleDiffs} | frame: ${frameW}x${frameH}`)
if (idleDiffs !== 0) process.exit(1)

// 2. 검수용 스프라이트 시트 PNG 렌더링
function renderGrid(fileName, rowsPoses, scale, gap = 8) {
  const cols = Math.max(...rowsPoses.map((r) => r.length))
  const cellW = frameW * scale, cellH = frameH * scale
  const W = cols * (cellW + gap) + gap
  const H = rowsPoses.length * (cellH + gap) + gap
  const rgba = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) {
    rgba[i * 4] = 20; rgba[i * 4 + 1] = 16; rgba[i * 4 + 2] = 26; rgba[i * 4 + 3] = 255
  }
  rowsPoses.forEach((row, ry) => row.forEach((pose, rx) => {
    const px = vampireRig.render(pose)
    const ox = gap + rx * (cellW + gap), oy = gap + ry * (cellH + gap)
    for (let y = 0; y < cellH; y++) for (let x = 0; x < cellW; x++) {
      const sx = Math.floor(x / scale), sy = Math.floor(y / scale)
      const col = normHex(px[sy * frameW + sx])
      const di = ((oy + y) * W + (ox + x)) * 4
      if (col) {
        const [r, g, b] = hexRgb(col)
        rgba[di] = r; rgba[di + 1] = g; rgba[di + 2] = b; rgba[di + 3] = 255
      } else {
        const isGround = sy === frameH - def.pad.bottom - 1
        rgba[di] = isGround ? 52 : 30
        rgba[di + 1] = isGround ? 34 : 24
        rgba[di + 2] = isGround ? 64 : 38
        rgba[di + 3] = 255
      }
    }
  }))
  const outPath = path.join(outDir, fileName)
  writePng(outPath, W, H, rgba)
  console.log(`Saved ${outPath} (${W}x${H})`)
}

const walkPoses = def.animations.find((a) => a.name === 'walk').poses
const atkPoses = def.animations.find((a) => a.name === 'attack').poses
renderGrid('vamp-walk-anim.png', [walkPoses.slice(0, 4), walkPoses.slice(4)], 4, 10)
renderGrid('vamp-mappa-attack.png', [atkPoses.slice(0, 4), atkPoses.slice(4)], 4, 10)
renderGrid('vamp-mappa-fx.png', [vampireAttackFxPoses.slice(0, 4), vampireAttackFxPoses.slice(4)], 4, 10)
renderGrid('vamp-mappa-sheet.png', def.animations.map((a) => a.poses), 3, 6)

// 3. 동작별 GIF89a 출력 (_preview/vampire-rig/vampire-*.gif)
for (const anim of def.animations) {
  const frames = anim.poses.map((p) => vampireRig.render(p))
  const buf = encodeGif(frames, frameW, frameH, 3, true, anim.frameMs)
  const gifPath = path.join(outDir, `vampire-${anim.name}.gif`)
  fs.writeFileSync(gifPath, buf)
  console.log(`Saved ${gifPath}: ${buf.length} bytes (${frames.length}F @ ${anim.frameMs}ms)`)
}

// 4. _preview/vampire-rig/vampire-rig-viewer.html 존재 시 DOM 모의 + 21F/7F 0-diff 패리티 검증
const viewerHtmlPath = path.join(outDir, 'vampire-rig-viewer.html')
if (fs.existsSync(viewerHtmlPath)) {
  const html = fs.readFileSync(viewerHtmlPath, 'utf8')
  const m = html.match(/<script>\s*([\s\S]*?)<\/script>/)
  if (!m) throw new Error('No <script> block found in _preview/vampire-rig/vampire-rig-viewer.html')
  const makeEl = (tag = 'div', id = '') => ({
    tag, id, className: '', innerHTML: '', textContent: '', children: [], dataset: {}, style: {},
    classList: { toggle() {}, add() {}, remove() {} },
    append(...a) { this.children.push(...a) },
    querySelectorAll() { return [] },
    getContext() { return { clearRect() {}, fillRect() {}, fillStyle: '' } },
    onclick: null,
  })
  const ctx = vm.createContext({
    Math, Object, Array, Map, Set, Uint8Array, Number, String,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    performance: { now: () => 0 },
    requestAnimationFrame: () => {},
    document: { getElementById: (id) => makeEl('div', id), createElement: (t) => makeEl(t), querySelectorAll: () => [] },
  })
  vm.runInContext(m[1] + '\nthis.__t = { def, renderPose, fw, fh, attackFxPoses };', ctx)
  let charDiffs = 0, fxDiffs = 0
  def.animations.forEach((a, ai) => a.poses.forEach((p, fi) => {
    const a1 = vampireRig.render(p), a2 = ctx.__t.renderPose(ctx.__t.def.animations[ai].poses[fi])
    for (let i = 0; i < frameW * frameH; i++) if (normHex(a1[i]) !== normHex(a2[i])) charDiffs++
  }))
  vampireAttackFxPoses.forEach((fp, fi) => {
    const f1 = vampireRig.render(fp), f2 = ctx.__t.renderPose(ctx.__t.attackFxPoses[fi])
    for (let i = 0; i < frameW * frameH; i++) if (normHex(f1[i]) !== normHex(f2[i])) fxDiffs++
  })
  console.log(`Viewer HTML parity diffs -> char(21F): ${charDiffs} | fx(7F): ${fxDiffs}`)
  if (charDiffs !== 0 || fxDiffs !== 0) process.exit(1)
}
