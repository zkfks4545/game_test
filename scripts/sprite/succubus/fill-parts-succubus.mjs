// 서큐버스 리그 파츠별 단독 출력: 파츠마다 [원본+메운 도트 그대로 | 메운 도트 노랑 표시] 두 칸
// 실행: node scripts/sprite/succubus/fill-parts-succubus.mjs <walk|kiss|idle> [파츠,파츠...] [이름]  → _preview/succubus-rig/succubus-fill-<원화>[-이름].png
import path from 'node:path'
import { writePng, hexRgb } from '../../pixel-io.mjs'
import { succubusRig, succubusWalkKeyRig, succubusKissKeyRig } from '../../../src/art/succubus-rig.ts'

const which = process.argv[2] ?? 'walk'
const rig = { walk: succubusWalkKeyRig, kiss: succubusKissKeyRig, idle: succubusRig }[which]
const parts = process.argv[3] ? process.argv[3].split(',') : rig.def.order
const { w, h } = rig
// 파츠가 차지하는 범위만 잘라 보여 준다 (원본·메움 합쳐서)
const S = 6, GAP = 12, LABEL = 4
const boxes = parts.map((p) => {
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  rig.layers[p].forEach((c, i) => { if (!c) return; const x = i % w, y = Math.floor(i / w); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) })
  return x1 < 0 ? null : [Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(w, x1 + 2), Math.min(h, y1 + 2)]
})
const W = Math.max(...boxes.filter(Boolean).map(([x0, , x1]) => (x1 - x0) * S * 2 + GAP * 3))
const H = boxes.reduce((s, b) => s + (b ? (b[3] - b[1]) * S + GAP + LABEL * 3 : 0), GAP)
const buf = Buffer.alloc(W * H * 4)
for (let i = 0; i < W * H; i++) { buf[i * 4] = 46; buf[i * 4 + 1] = 52; buf[i * 4 + 2] = 64; buf[i * 4 + 3] = 255 }
const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const p = (y * W + x) * 4; buf[p] = c[0]; buf[p + 1] = c[1]; buf[p + 2] = c[2] }
let oy = GAP
parts.forEach((p, n) => {
  const b = boxes[n]
  if (!b) return
  const [x0, y0, x1, y1] = b
  // 파츠 번호: 분홍 막대 n+1 개
  for (let j = 0; j <= n; j++) for (let y = 0; y < LABEL * 2; y++) for (let x = 0; x < 3; x++) put(GAP + j * 6 + x, oy + y, [255, 179, 217])
  oy += LABEL * 3
  const layer = rig.layers[p], mark = rig.filled[p]
  for (let k = 0; k < 2; k++) {
    const ox = GAP + k * ((x1 - x0) * S + GAP)
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w + x, c = layer[i]
      for (let j = 0; j < S; j++) for (let q = 0; q < S; q++) {
        const grid = (j === 0 && y % 10 === 0) || (q === 0 && x % 10 === 0)
        let col = c ? hexRgb(c.slice(0, 7)) : grid ? [70, 80, 96] : null
        if (c && k === 1 && mark[i]) col = (j + q) % 3 === 0 ? [255, 225, 40] : col.map((v) => Math.round(v * 0.55 + 255 * 0.45 * (v === col[0] ? 1 : 0.8)))
        if (col) put(ox + (x - x0) * S + q, oy + (y - y0) * S + j, col)
      }
    }
  }
  oy += (y1 - y0) * S + GAP
})
const out = path.resolve(process.cwd(), '_preview/succubus-rig', `succubus-fill-${which}${process.argv[4] ? '-' + process.argv[4] : ''}.png`)
writePng(out, W, H, buf)
console.log('wrote', out, W, H, '파츠 순서:', parts.map((p, i) => `${i + 1}=${rig.def.labels[p]}`).join(', '))
