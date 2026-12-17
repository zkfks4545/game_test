import fs from 'node:fs'
import path from 'node:path'
import { writePng, hexRgb, readPngAsBgr } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const W = 1024
const H = 935
const raw = readPngAsBgr(path.resolve(process.cwd(), '_preview/shieldbearer-rig/source/shieldbearer-source.png'))
const getRgba = (x, y) => {
  const i = (y * W + x) * 4
  return [raw[i + 2], raw[i + 1], raw[i], raw[i + 3]]
}

// 1. Exterior BFS background removal (alpha=0 or near-white)
const bg = new Uint8Array(W * H)
const q = new Int32Array(W * H)
let qh = 0, qt = 0
const isBgPx = (r, g, b, a) => a < 128 || (r > 232 && g > 232 && b > 232)
const trySeed = (x, y) => {
  const idx = y * W + x
  if (bg[idx]) return
  const [r, g, b, a] = getRgba(x, y)
  if (isBgPx(r, g, b, a)) { bg[idx] = 1; q[qt++] = idx }
}
for (let x = 0; x < W; x++) { trySeed(x, 0); trySeed(x, H - 1) }
for (let y = 0; y < H; y++) { trySeed(0, y); trySeed(W - 1, y) }

while (qh < qt) {
  const idx = q[qh++]
  const x = idx % W, y = (idx - x) / W
  if (x > 0 && !bg[idx - 1]) { const [r, g, b, a] = getRgba(x - 1, y); if (isBgPx(r, g, b, a)) { bg[idx - 1] = 1; q[qt++] = idx - 1 } }
  if (x + 1 < W && !bg[idx + 1]) { const [r, g, b, a] = getRgba(x + 1, y); if (isBgPx(r, g, b, a)) { bg[idx + 1] = 1; q[qt++] = idx + 1 } }
  if (y > 0 && !bg[idx - W]) { const [r, g, b, a] = getRgba(x, y - 1); if (isBgPx(r, g, b, a)) { bg[idx - W] = 1; q[qt++] = idx - W } }
  if (y + 1 < H && !bg[idx + W]) { const [r, g, b, a] = getRgba(x, y + 1); if (isBgPx(r, g, b, a)) { bg[idx + W] = 1; q[qt++] = idx + W } }
}

let minX = W, maxX = -1, minY = H, maxY = -1
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    if (!bg[y * W + x]) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  }
}
const fgW = maxX - minX + 1
const fgH = maxY - minY + 1
const targetH = 88
const cellSize = fgH / targetH
const targetW = Math.round(fgW / cellSize)

const shieldbearerPalette = [
  '#1b0e20', // 0: outline dark plum
  '#f0eef8', // 1: armor specular white-silver
  '#c8c4dc', // 2: armor light silver
  '#9692b0', // 3: armor mid silver
  '#645e7e', // 4: armor shadow
  '#3e3854', // 5: armor deep shadow
  '#b42a46', // 6: crimson highlight (shield/cape)
  '#8c1c36', // 7: crimson mid
  '#601228', // 8: crimson dark
  '#3c0c1c', // 9: crimson deep shadow
  '#f8d468', // 10: gold bright
  '#dca03c', // 11: gold mid
  '#a46824', // 12: gold shade
  '#fce0cc', // 13: skin light
  '#e8b8a4', // 14: skin mid
  '#c48a7a', // 15: skin shadow
  '#7e4438', // 16: brown hair/boots light
  '#562a24', // 17: brown hair/boots mid
  '#36181a', // 18: brown hair/boots dark
  '#c8304c', // 19: crimson eye bright
  '#78162c', // 20: crimson eye dark
  '#ffffff', // 21: eye sclera
]

const palRgb = shieldbearerPalette.map(hexRgb)
const nearestIdx = ([r, g, b]) => {
  let best = 0, bestD = Infinity
  for (let i = 0; i < palRgb.length; i++) {
    const [pr, pg, pb] = palRgb[i]
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

const padX = 2, padY = 1
const outW = targetW + padX * 2
const outH = targetH + padY * 2
const rows = []
for (let y = 0; y < outH; y++) {
  let row = ''
  for (let x = 0; x < outW; x++) {
    const cy = y - padY, cx = x - padX
    if (cy < 0 || cy >= targetH || cx < 0 || cx >= targetW) { row += '.'; continue }
    const x0 = Math.floor(minX + (cx + 0.2) * cellSize)
    const x1 = Math.max(x0 + 1, Math.floor(minX + (cx + 0.8) * cellSize))
    const y0 = Math.floor(minY + (cy + 0.2) * cellSize)
    const y1 = Math.max(y0 + 1, Math.floor(minY + (cy + 0.8) * cellSize))
    let fgCount = 0, total = 0, sr = 0, sg = 0, sb = 0
    for (let yy = y0; yy < y1 && yy < H; yy++) {
      for (let xx = x0; xx < x1 && xx < W; xx++) {
        total++
        if (!bg[yy * W + xx]) {
          const [r, g, b] = getRgba(xx, yy)
          fgCount++; sr += r; sg += g; sb += b
        }
      }
    }
    if (total > 0 && fgCount / total >= 0.45) {
      const rgb = [Math.round(sr / fgCount), Math.round(sg / fgCount), Math.round(sb / fgCount)]
      row += CHARS[nearestIdx(rgb)]
    } else {
      row += '.'
    }
  }
  rows.push(row)
}

const sc = 4
const pngBuf = Buffer.alloc(outW * sc * outH * sc * 4)
for (let y = 0; y < outH; y++) {
  for (let x = 0; x < outW; x++) {
    const ch = rows[y][x]
    const idx = ch === '.' ? -1 : CHARS.indexOf(ch)
    const [r, g, b] = idx >= 0 ? palRgb[idx] : [0, 0, 0]
    const a = idx >= 0 ? 255 : 0
    for (let sy = 0; sy < sc; sy++) {
      for (let sx = 0; sx < sc; sx++) {
        const p = ((y * sc + sy) * (outW * sc) + (x * sc + sx)) * 4
        pngBuf[p] = r; pngBuf[p + 1] = g; pngBuf[p + 2] = b; pngBuf[p + 3] = a
      }
    }
  }
}
writePng(path.resolve(process.cwd(), '_preview/shieldbearer-rig/shieldbearer-base-quantized.png'), outW * sc, outH * sc, pngBuf)
const sourceTs = `// 방패병(Shieldbearer) 원본 픽셀 시안 (${outW}x${outH}, 왼쪽 진행 방향)
export const shieldbearerPalette: string[] = ${JSON.stringify(shieldbearerPalette, null, 2)}

export const shieldbearerRows: string[] = ${JSON.stringify(rows, null, 2)}
`
fs.writeFileSync(path.resolve(process.cwd(), 'src/art/shieldbearer-source.ts'), sourceTs, 'utf8')
console.log(`Wrote src/art/shieldbearer-source.ts (${outW}x${outH}) -> _preview/shieldbearer-rig/shieldbearer-base-quantized.png`)
