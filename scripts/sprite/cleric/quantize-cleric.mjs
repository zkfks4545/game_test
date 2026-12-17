import fs from 'node:fs'
import path from 'node:path'
import { writePng, hexRgb, readPngAsBgr } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const W = 1024, H = 935

const clericPalette = [
  '#241428', // 0: outline dark plum
  '#fff8f0', // 1: vestment white highlight
  '#ead6d4', // 2: vestment cream mid
  '#c4a8b0', // 3: vestment shadow
  '#6872a4', // 4: navy cloth highlight
  '#424a7a', // 5: navy cloth mid
  '#2a2e54', // 6: navy cloth shadow
  '#f8d46c', // 7: gold bright
  '#dc9c3c', // 8: gold mid
  '#9c6428', // 9: gold shadow
  '#f8d8c8', // 10: hair blonde-peach light
  '#e4b4a4', // 11: hair blonde-peach mid
  '#bc847c', // 12: hair shadow
  '#fce4d4', // 13: skin highlight
  '#f0bea8', // 14: skin mid
  '#c8887c', // 15: skin shadow
  '#96524e', // 16: wood/boot/book mid
  '#643238', // 17: wood/boot/book dark
  '#9ce0ff', // 18: crystal/gem bright cyan
  '#5294e0', // 19: crystal/eye mid blue
  '#2c529c', // 20: crystal/eye deep blue
  '#ffffff', // 21: specular white
]
const palRgb = clericPalette.map(hexRgb)

const raw = readPngAsBgr(path.resolve(process.cwd(), '_preview/cleric-rig/source/cleric-source.png'))
const getRgba = (x, y) => {
  const i = (y * W + x) * 4
  return [raw[i + 2], raw[i + 1], raw[i], raw[i + 3]]
}

const bg = new Uint8Array(W * H)
const q = new Int32Array(W * H)
let qh = 0, qt = 0
const isBgPx = (r, g, b, a) => a < 128 || (r > 236 && g > 236 && b > 236)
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
const targetH = 92
const cellSize = fgH / targetH
const cols = Math.round(fgW / cellSize)
const outW = cols + 2
const outH = targetH + 2

function nearestPal(r, g, b) {
  let best = 0, bestD = 1e12
  for (let i = 0; i < palRgb.length; i++) {
    const [pr, pg, pb] = palRgb[i]
    const d = (r - pr) ** 2 * 1.15 + (g - pg) ** 2 * 1.3 + (b - pb) ** 2
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

const rows = []
for (let gy = 0; gy < outH; gy++) {
  let line = ''
  for (let gx = 0; gx < outW; gx++) {
    if (gx === 0 || gy === 0 || gx === outW - 1 || gy === outH - 1) {
      line += '.'
      continue
    }
    const cx0 = minX + (gx - 1) * cellSize
    const cy0 = minY + (gy - 1) * cellSize
    let fgCount = 0, total = 0
    const votes = new Map()
    for (let sy = 0.2; sy <= 0.85; sy += 0.16) {
      for (let sx = 0.2; sx <= 0.85; sx += 0.16) {
        const px = Math.min(W - 1, Math.max(0, Math.round(cx0 + sx * cellSize)))
        const py = Math.min(H - 1, Math.max(0, Math.round(cy0 + sy * cellSize)))
        total++
        if (bg[py * W + px]) continue
        const [r, g, b, a] = getRgba(px, py)
        if (a < 128) continue
        fgCount++
        const pi = nearestPal(r, g, b)
        votes.set(pi, (votes.get(pi) ?? 0) + 1)
      }
    }
    if (fgCount < total * 0.35 || votes.size === 0) {
      line += '.'
    } else {
      let bestPi = 0, bestV = -1
      for (const [pi, v] of votes) {
        if (v > bestV) { bestV = v; bestPi = pi }
      }
      line += CHARS[bestPi]
    }
  }
  rows.push(line)
}

const sc = 4
const pw = outW * sc, ph = outH * sc
const buf = Buffer.alloc(pw * ph * 4)
for (let y = 0; y < ph; y++) {
  for (let x = 0; x < pw; x++) {
    const p = (y * pw + x) * 4
    buf[p] = 28; buf[p + 1] = 22; buf[p + 2] = 44; buf[p + 3] = 255
  }
}
for (let y = 0; y < outH; y++) {
  for (let x = 0; x < outW; x++) {
    const ch = rows[y][x]
    if (ch === '.') continue
    const [rv, gv, bv] = palRgb[CHARS.indexOf(ch)]
    for (let dy = 0; dy < sc; dy++) {
      for (let dx = 0; dx < sc; dx++) {
        const p = ((y * sc + dy) * pw + (x * sc + dx)) * 4
        buf[p] = rv; buf[p + 1] = gv; buf[p + 2] = bv; buf[p + 3] = 255
      }
    }
  }
}
writePng(path.resolve(process.cwd(), '_preview/cleric-rig/cleric-quantized.png'), pw, ph, buf)
fs.writeFileSync(
  path.resolve(process.cwd(), 'src/art/cleric-source.ts'),
  `// 성직자(Cleric) 시안 (${outW}x${outH}, 22색 팔레트)\n` +
    `export const clericPalette: string[] = ${JSON.stringify(clericPalette, null, 2)}\n\n` +
    `export const clericRows: string[] = ${JSON.stringify(rows, null, 2)}\n`,
  'utf8',
)
console.log(`Wrote _preview/cleric-rig/cleric-quantized.png (${outW}x${outH}) and src/art/cleric-source.ts`)
