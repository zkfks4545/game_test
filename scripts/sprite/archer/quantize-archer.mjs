import fs from 'node:fs'
import path from 'node:path'
import { writePng, hexRgb, readPngAsBgr } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'

const archerPalette = [
  '#1c0e1e', // 0: outline dark plum
  '#d88878', // 1: hair highlight
  '#b6645c', // 2: hair mid
  '#8c4246', // 3: hair shadow
  '#5e2c36', // 4: hair deep shadow
  '#8a7c62', // 5: cloak light olive
  '#645844', // 6: cloak mid olive
  '#443c32', // 7: cloak shadow
  '#c83c4c', // 8: ribbon/cape crimson bright
  '#9c283a', // 9: ribbon/cape crimson mid
  '#661828', // 10: cape/bow dark crimson
  '#f8d474', // 11: gold bright
  '#dc9c3c', // 12: gold mid
  '#9c6424', // 13: gold shadow
  '#f8e4d4', // 14: blouse/feather cream bright
  '#d8b8ac', // 15: blouse/feather cream shadow
  '#fce0cc', // 16: skin highlight
  '#f2beaa', // 17: skin mid
  '#c8887c', // 18: skin shadow
  '#9c544e', // 19: leather/boot/bow mid
  '#70383a', // 20: leather/boot/bow shadow
  '#4a2a36', // 21: thigh-highs dark plum
  '#c42c44', // 22: eye red
  '#ffffff', // 23: eye/bowstring white
]
const palRgb = archerPalette.map(hexRgb)

function loadMasked(binPath, W, H) {
  const raw = readPngAsBgr(path.resolve(process.cwd(), binPath))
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
  return { W, H, bg, getRgba, minX, maxX, minY, maxY, fgW: maxX - minX + 1, fgH: maxY - minY + 1 }
}

function nearestPal(r, g, b) {
  let best = 0, bestD = 1e12
  for (let i = 0; i < palRgb.length; i++) {
    const [pr, pg, pb] = palRgb[i]
    const d = (r - pr) ** 2 * 1.15 + (g - pg) ** 2 * 1.3 + (b - pb) ** 2
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

function quantizeSprite(img, cellSize, previewName) {
  const cols = Math.round(img.fgW / cellSize)
  const rowsCount = Math.round(img.fgH / cellSize)
  const outW = cols + 2
  const outH = rowsCount + 2
  const rows = []
  for (let gy = 0; gy < outH; gy++) {
    let line = ''
    for (let gx = 0; gx < outW; gx++) {
      if (gx === 0 || gy === 0 || gx === outW - 1 || gy === outH - 1) {
        line += '.'
        continue
      }
      const cx0 = img.minX + (gx - 1) * cellSize
      const cy0 = img.minY + (gy - 1) * cellSize
      let fgCount = 0, total = 0
      const votes = new Map()
      for (let sy = 0.2; sy <= 0.85; sy += 0.16) {
        for (let sx = 0.2; sx <= 0.85; sx += 0.16) {
          const px = Math.min(img.W - 1, Math.max(0, Math.round(cx0 + sx * cellSize)))
          const py = Math.min(img.H - 1, Math.max(0, Math.round(cy0 + sy * cellSize)))
          total++
          if (img.bg[py * img.W + px]) continue
          const [r, g, b, a] = img.getRgba(px, py)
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

  // Render 4x preview PNG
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
  writePng(path.resolve(process.cwd(), `_preview/archer-rig/${previewName}`), pw, ph, buf)
  console.log(`Wrote _preview/archer-rig/${previewName}: ${outW}x${outH}`)
  return { rows, outW, outH }
}

const idleImg = loadMasked('_preview/archer-rig/source/archer-idle-source.png', 910, 1024)
const atkImg = loadMasked('_preview/archer-rig/source/archer-attack-source.png', 1024, 935)
const cellSize = idleImg.fgH / 92

const idleQ = quantizeSprite(idleImg, cellSize, 'archer-idle-quantized.png')
const atkQ = quantizeSprite(atkImg, cellSize, 'archer-attack-quantized.png')

fs.writeFileSync(
  path.resolve(process.cwd(), 'src/art/archer-source.ts'),
  `// 궁수(Archer) 대기 시안 (${idleQ.outW}x${idleQ.outH}, 24색 팔레트)\n` +
    `export const archerPalette: string[] = ${JSON.stringify(archerPalette, null, 2)}\n\n` +
    `export const archerRows: string[] = ${JSON.stringify(idleQ.rows, null, 2)}\n`,
  'utf8',
)
fs.writeFileSync(
  path.resolve(process.cwd(), 'src/art/archer-attack-source.ts'),
  `// 궁수(Archer) 사격 키포즈 시안 (${atkQ.outW}x${atkQ.outH}, archerPalette 공유)\n` +
    `export const archerAttackRows: string[] = ${JSON.stringify(atkQ.rows, null, 2)}\n`,
  'utf8',
)
console.log('Wrote src/art/archer-source.ts and src/art/archer-attack-source.ts')
