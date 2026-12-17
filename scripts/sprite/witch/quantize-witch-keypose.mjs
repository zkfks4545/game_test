import fs from 'node:fs'
import path from 'node:path'
import { witchPalette } from '../../../src/art/witch-source.ts'
import { writePng, hexRgb, readPngAsBgr } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
function arg(name, fallback) {
  const idx = process.argv.indexOf(name)
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback
}

const rawPath = arg('--raw', null)
const W = Number(arg('--w', 1024))
const H = Number(arg('--h', 1024))
const targetH = Number(arg('--target-h', 104))
const outTs = arg('--out-ts', 'src/art/witch-walk-source.ts')
const exportName = arg('--export', 'witchWalkRows')
const previewName = arg('--preview', 'witch-walk-quantized.png')

const raw = readPngAsBgr(path.resolve(process.cwd(), rawPath))
const getRgb = (x, y) => {
  const i = (y * W + x) * 3
  return [raw[i + 2], raw[i + 1], raw[i]]
}

// 1. Exterior BFS near-white background removal
const bg = new Uint8Array(W * H)
const q = new Int32Array(W * H)
let qh = 0, qt = 0
const isNearWhite = (r, g, b) => r > 232 && g > 232 && b > 232
const trySeed = (x, y) => {
  const idx = y * W + x
  if (bg[idx]) return
  const [r, g, b] = getRgb(x, y)
  if (isNearWhite(r, g, b)) { bg[idx] = 1; q[qt++] = idx }
}
for (let x = 0; x < W; x++) { trySeed(x, 0); trySeed(x, H - 1) }
for (let y = 0; y < H; y++) { trySeed(0, y); trySeed(W - 1, y) }

while (qh < qt) {
  const idx = q[qh++]
  const x = idx % W, y = (idx - x) / W
  if (x > 0 && !bg[idx - 1]) { const [r, g, b] = getRgb(x - 1, y); if (isNearWhite(r, g, b)) { bg[idx - 1] = 1; q[qt++] = idx - 1 } }
  if (x + 1 < W && !bg[idx + 1]) { const [r, g, b] = getRgb(x + 1, y); if (isNearWhite(r, g, b)) { bg[idx + 1] = 1; q[qt++] = idx + 1 } }
  if (y > 0 && !bg[idx - W]) { const [r, g, b] = getRgb(x, y - 1); if (isNearWhite(r, g, b)) { bg[idx - W] = 1; q[qt++] = idx - W } }
  if (y + 1 < H && !bg[idx + W]) { const [r, g, b] = getRgb(x, y + 1); if (isNearWhite(r, g, b)) { bg[idx + W] = 1; q[qt++] = idx + W } }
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
const cellSize = fgH / targetH
const targetW = Math.round(fgW / cellSize)

const palRgb = witchPalette.map(hexRgb)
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
          const [r, g, b] = getRgb(xx, yy)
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
writePng(path.resolve(process.cwd(), '_preview/witch-rig', previewName), outW * sc, outH * sc, pngBuf)
const ts = `// 마녀 키포즈 시안 (${outW}x${outH}, witchPalette 공유)\nexport const ${exportName}: string[] = ${JSON.stringify(rows, null, 2)}\n`
fs.writeFileSync(path.resolve(process.cwd(), outTs), ts, 'utf8')
console.log(`Wrote ${outTs} (${outW}x${outH}) -> _preview/witch-rig/${previewName}`)
