// 서큐버스 파트맵 수정 전/후 비교 시트: 항목마다 [원화 | 수정 전 | 수정 후] 를 한 줄로 붙인다 → _preview/succubus-rig/succubus-partmap-compare.png
// 입력: _preview/succubus-rig/succubus-src-{idle,walk,kiss}.png, succubus-partmap-*-before.png, succubus-partmap-*-edges.png (모두 도트 1칸 = 5px)
// 실행: node scripts/sprite/succubus/compare-succubus-partmap.mjs  (기본: 지적 8곳 수정 전/후)
//       node scripts/sprite/succubus/compare-succubus-partmap.mjs <출력.png> <열: src,before,edges 중> '<[["walk",[x0,y0,x1,y1],배율],...]>'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { writePng } from '../../pixel-io.mjs'

const dir = path.resolve(process.cwd(), '_preview/succubus-rig')
function readPng(file) {
  const b = fs.readFileSync(path.join(dir, file))
  let p = 8, w = 0, h = 0, ct = 6
  const idat = []
  while (p < b.length) {
    const len = b.readUInt32BE(p), type = b.toString('ascii', p + 4, p + 8), data = b.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9] }
    if (type === 'IDAT') idat.push(data)
    p += 12 + len
  }
  const bpp = ct === 6 ? 4 : 3
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const out = Buffer.alloc(w * h * 4)
  const prev = Buffer.alloc(w * bpp), cur = Buffer.alloc(w * bpp)
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w * bpp + 1)]
    raw.copy(cur, 0, y * (w * bpp + 1) + 1, (y + 1) * (w * bpp + 1))
    for (let i = 0; i < w * bpp; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c)
      cur[i] = (cur[i] + [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f]) & 255
    }
    for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) out[(y * w + x) * 4 + k] = k < bpp ? cur[x * bpp + k] : 255
    cur.copy(prev)
  }
  return { w, h, px: out }
}

const S = 5, GAP = 10, ROWGAP = 16
const [outArg, colArg, itemArg] = process.argv.slice(2)
const COLS = (colArg ?? 'src,before,edges').split(',')
let items = [
  ['idle', [8, 52, 38, 80]], ['idle', [14, 50, 44, 70]], ['idle', [18, 72, 52, 95]], ['idle', [36, 76, 70, 102]],
  ['idle', [24, 96, 56, 133]], ['walk', [14, 76, 56, 115]], ['kiss', [8, 50, 40, 80]], ['kiss', [36, 50, 72, 84]],
]
if (itemArg) items = JSON.parse(itemArg)
const FILE = { src: (w) => `succubus-src-${w}.png`, before: (w) => `succubus-partmap-${w}-before.png`, edges: (w) => `succubus-partmap-${w}-edges.png` }
const imgs = {}
for (const w of new Set(items.map(([w]) => w))) imgs[w] = COLS.map((c) => readPng(FILE[c](w)))
const zoomOf = (it) => it[2] ?? 2
const cell = ([x0, y0, x1, y1], Z = 2) => [(x1 - x0) * S * Z, (y1 - y0) * S * Z]
const W = Math.max(...items.map((it) => cell(it[1], zoomOf(it))[0] * COLS.length + GAP * (COLS.length + 1)))
const H = items.reduce((s, it) => s + cell(it[1], zoomOf(it))[1] + ROWGAP, ROWGAP)
const buf = Buffer.alloc(W * H * 4)
for (let i = 0; i < W * H; i++) { buf[i * 4] = 20; buf[i * 4 + 1] = 16; buf[i * 4 + 2] = 34; buf[i * 4 + 3] = 255 }
let oy = ROWGAP
items.forEach((it, n) => {
  const [w, r] = it, Z = zoomOf(it)
  const [cw, chh] = cell(r, Z)
  imgs[w].forEach((img, k) => {
    const ox = GAP + k * (cw + GAP)
    for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) {
      const sx = r[0] * S + Math.floor(x / Z), sy = r[1] * S + Math.floor(y / Z)
      if (sx >= img.w || sy >= img.h) continue
      const s = (sy * img.w + sx) * 4, d = ((oy + y) * W + ox + x) * 4
      buf[d] = img.px[s]; buf[d + 1] = img.px[s + 1]; buf[d + 2] = img.px[s + 2]
    }
  })
  // 항목 번호 표시: 왼쪽 위 작은 막대 n+1 개
  for (let j = 0; j <= n; j++) for (let y = -12; y < -4; y++) for (let x = 0; x < 3; x++) { const d = ((oy + y) * W + GAP + j * 6 + x) * 4; buf[d] = 255; buf[d + 1] = 179; buf[d + 2] = 217 }
  oy += chh + ROWGAP
})
const outName = outArg ?? 'succubus-partmap-compare.png'
writePng(path.join(dir, outName), W, H, buf)
console.log('wrote _preview/succubus-rig/' + outName, W, H)
