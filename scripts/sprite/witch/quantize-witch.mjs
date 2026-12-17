import fs from 'node:fs'
import path from 'node:path'
import { writePng, hexRgb, readPngAsBgr } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const W = 896
const H = 1200
const rawPath = path.resolve(process.cwd(), '_preview/witch-rig/source/witch-concept-source.png')
const raw = readPngAsBgr(rawPath)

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

// 2. Foreground bounding box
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
const targetH = 104
const cellSize = fgH / targetH
const targetW = Math.round(fgW / cellSize)
console.log(`FG bbox: ${fgW}x${fgH} at (${minX},${minY}) -> cell=${cellSize.toFixed(2)}px -> grid ${targetW}x${targetH}`)

// 3. Center-60% cell sampling
const cells = Array.from({ length: targetH }, () => new Array(targetW).fill(null))
const fgColors = []
for (let cy = 0; cy < targetH; cy++) {
  for (let cx = 0; cx < targetW; cx++) {
    const x0 = Math.floor(minX + (cx + 0.2) * cellSize)
    const x1 = Math.max(x0 + 1, Math.floor(minX + (cx + 0.8) * cellSize))
    const y0 = Math.floor(minY + (cy + 0.2) * cellSize)
    const y1 = Math.max(y0 + 1, Math.floor(minY + (cy + 0.8) * cellSize))
    let fgCount = 0, total = 0, sr = 0, sg = 0, sb = 0
    for (let y = y0; y < y1 && y < H; y++) {
      for (let x = x0; x < x1 && x < W; x++) {
        total++
        if (!bg[y * W + x]) {
          const [r, g, b] = getRgb(x, y)
          fgCount++; sr += r; sg += g; sb += b
        }
      }
    }
    if (total > 0 && fgCount / total >= 0.45) {
      const rgb = [Math.round(sr / fgCount), Math.round(sg / fgCount), Math.round(sb / fgCount)]
      cells[cy][cx] = rgb
      fgColors.push(rgb)
    }
  }
}

// 4. Curated Witch cel-shaded palette matching title-screen appearance
const witchPalette = [
  '#1b0e20', // 0: outline dark plum
  '#221c34', // 1: deep charcoal-navy shadow (hat/dress)
  '#2f2644', // 2: charcoal-indigo mid
  '#41375b', // 3: indigo dress/hat mid-light
  '#5a4e78', // 4: indigo highlight
  '#342038', // 5: boot dark
  '#52324c', // 6: boot mid
  '#e4def4', // 7: silver-lavender hair highlight
  '#c4b8e2', // 8: silver-lavender hair mid
  '#9688ba', // 9: silver-lavender hair shadow
  '#6c5e90', // 10: hair deep shadow
  '#fcdcc8', // 11: skin light
  '#eab8a4', // 12: skin mid
  '#c88c7c', // 13: skin shadow
  '#e4b252', // 14: gold bright
  '#b67a2e', // 15: gold shade
  '#f8df88', // 16: gold specular
  '#6c4434', // 17: leather/cork/bracer mid
  '#462920', // 18: leather/cork/bracer dark
  '#9c6a4e', // 19: leather/cork light
  '#562468', // 20: eye upper deep purple
  '#9c4688', // 21: eye lower rose-purple
  '#e8c4dc', // 22: eye specular / blush highlight
  '#7ef0b0', // 23: potion emerald bright
  '#3fbf86', // 24: potion emerald mid
  '#1f845c', // 25: potion emerald dark
  '#c9ffe2', // 26: potion glow specular
  '#9e2238', // 27: hatband crimson gem mid
  '#5c1424', // 28: hatband crimson gem dark
  '#c83850', // 29: hatband crimson gem bright
  '#b054d8', // 30: belt vial magenta
]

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

const rows = []
const padX = 2, padY = 1
const outW = targetW + padX * 2
const outH = targetH + padY * 2
for (let y = 0; y < outH; y++) {
  let row = ''
  for (let x = 0; x < outW; x++) {
    const cy = y - padY, cx = x - padX
    const rgb = cy >= 0 && cy < targetH && cx >= 0 && cx < targetW ? cells[cy][cx] : null
    row += rgb ? CHARS[nearestIdx(rgb)] : '.'
  }
  rows.push(row)
}

// Render 4x preview PNG
const scale = 4
const pngBuf = Buffer.alloc(outW * scale * outH * scale * 4)
for (let y = 0; y < outH; y++) {
  for (let x = 0; x < outW; x++) {
    const ch = rows[y][x]
    const idx = ch === '.' ? -1 : CHARS.indexOf(ch)
    const [r, g, b] = idx >= 0 ? palRgb[idx] : [0, 0, 0]
    const a = idx >= 0 ? 255 : 0
    for (let sy = 0; sy < scale; sy++) {
      for (let sx = 0; sx < scale; sx++) {
        const p = ((y * scale + sy) * (outW * scale) + (x * scale + sx)) * 4
        pngBuf[p] = r; pngBuf[p + 1] = g; pngBuf[p + 2] = b; pngBuf[p + 3] = a
      }
    }
  }
}
writePng(path.resolve(process.cwd(), '_preview/witch-rig/witch-base-quantized.png'), outW * scale, outH * scale, pngBuf)

// Write src/art/witch-source.ts
const sourceTs = `// 마녀(Witch) 원본 픽셀 시안 (${outW}x${outH}, 왼쪽 진행 방향)
export const witchPalette: string[] = ${JSON.stringify(witchPalette, null, 2)}

export const witchRows: string[] = ${JSON.stringify(rows, null, 2)}
`
fs.writeFileSync(path.resolve(process.cwd(), 'src/art/witch-source.ts'), sourceTs, 'utf8')
console.log(`Wrote src/art/witch-source.ts (${outW}x${outH}) and _preview/witch-rig/witch-base-quantized.png`)
