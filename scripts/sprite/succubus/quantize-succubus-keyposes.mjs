import fs from 'node:fs'
import path from 'node:path'
import { succubusPalette, succubusRows } from '../../../src/art/succubus-side-source.ts'
import { writePng, hexRgb, readPngAsBgr } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const palRgb = succubusPalette.map(hexRgb)

// Measure idle foreground height so walk & attack match exact 1:1 scale
let idleMinY = 999, idleMaxY = -1
for (let y = 0; y < succubusRows.length; y++) {
  for (let x = 0; x < succubusRows[y].length; x++) {
    if (succubusRows[y][x] !== '.') {
      if (y < idleMinY) idleMinY = y
      if (y > idleMaxY) idleMaxY = y
    }
  }
}
const TARGET_H = idleMaxY - idleMinY + 1
console.log('Idle foreground height:', TARGET_H)

function loadMasked(binPath, W = 1024, H = 1024) {
  const raw = readPngAsBgr(path.resolve(process.cwd(), binPath))
  const getRgba = (x, y) => {
    const i = (y * W + x) * 4
    return [raw[i + 2], raw[i + 1], raw[i], raw[i + 3]]
  }
  const bg = new Uint8Array(W * H)
  const q = new Int32Array(W * H)
  let qh = 0, qt = 0
  const isBgPx = (r, g, b, a) => a < 128 || (r > 226 && g > 226 && b > 226)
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
  // Also flood enclosed pure-white pockets (e.g. between legs/arm/wings)
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x
      if (bg[idx]) continue
      const [r, g, b] = getRgba(x, y)
      if (r > 246 && g > 246 && b > 246 && Math.abs(r - g) < 5 && Math.abs(r - b) < 5) {
        bg[idx] = 1
      }
    }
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

function quantize(img, previewName) {
  const cellSize = img.fgH / TARGET_H
  const cols = Math.round(img.fgW / cellSize)
  const outW = cols + 2
  const outH = TARGET_H + 2
  const rows = []
  for (let gy = 0; gy < outH; gy++) {
    let line = ''
    for (let gx = 0; gx < outW; gx++) {
      if (gx === 0 || gy === 0 || gx === outW - 1 || gy === outH - 1) { line += '.'; continue }
      const cx0 = img.minX + (gx - 0.5) * cellSize
      const cy0 = img.minY + (gy - 0.5) * cellSize
      const px = Math.min(img.W - 1, Math.max(0, Math.round(cx0)))
      const py = Math.min(img.H - 1, Math.max(0, Math.round(cy0)))
      if (img.bg[py * img.W + px]) {
        line += '.'
        continue
      }
      const [r, g, b, a] = img.getRgba(px, py)
      if (a < 128) {
        line += '.'
        continue
      }
      // Preserve crisp 1px dark outlines & bright eye speculars from center 3x3
      let bestPi = nearestPal(r, g, b)
      const [cr, cg, cb] = [r, g, b]
      if (cr < 55 && cg < 35 && cb < 45) bestPi = 0
      line += CHARS[bestPi]
    }
    rows.push(line)
  }

  // Strip exterior white/gray JPEG fringe pixels adjacent to transparent background
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 1; y < outH - 1; y++) {
      const arr = rows[y].split('')
      for (let x = 1; x < outW - 1; x++) {
        const ch = arr[x]
        if (ch === '.') continue
        const [r, g, b] = palRgb[CHARS.indexOf(ch)]
        if (r > 200 && g > 195 && b > 200 && Math.abs(r - b) < 20) {
          let dotNeighbors = 0
          for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
            if (rows[ny][nx] === '.') dotNeighbors++
          }
          if (dotNeighbors >= 1) arr[x] = '.'
        }
      }
      rows[y] = arr.join('')
    }
  }

  const sc = 3
  const pw = outW * sc, ph = outH * sc
  const buf = Buffer.alloc(pw * ph * 4)
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const p = (y * pw + x) * 4
    buf[p] = 28; buf[p + 1] = 22; buf[p + 2] = 44; buf[p + 3] = 255
  }
  for (let y = 0; y < outH; y++) for (let x = 0; x < outW; x++) {
    const ch = rows[y][x]
    if (ch === '.') continue
    const [rv, gv, bv] = palRgb[CHARS.indexOf(ch)]
    for (let dy = 0; dy < sc; dy++) for (let dx = 0; dx < sc; dx++) {
      const p = ((y * sc + dy) * pw + (x * sc + dx)) * 4
      buf[p] = rv; buf[p + 1] = gv; buf[p + 2] = bv; buf[p + 3] = 255
    }
  }
  writePng(path.resolve(process.cwd(), `_preview/succubus-rig/${previewName}`), pw, ph, buf)
  console.log(`Wrote _preview/succubus-rig/${previewName}: ${outW}x${outH}`)
  return { rows, outW, outH }
}

const walkImg = loadMasked('_preview/succubus-rig/source/succubus-walk-source.png')
const atkImg = loadMasked('_preview/succubus-rig/source/succubus-attack-source.png')
const walkQ = quantize(walkImg, 'succubus-walk-quantized.png')
const atkQ = quantize(atkImg, 'succubus-attack-quantized.png')

fs.writeFileSync(
  path.resolve(process.cwd(), 'src/art/succubus-walk-source.ts'),
  `// 서큐버스(Succubus) 걷기 키포즈 시안 (${walkQ.outW}x${walkQ.outH}, succubusPalette 공유)\n` +
    `export const succubusWalkRows: string[] = ${JSON.stringify(walkQ.rows, null, 2)}\n`,
  'utf8',
)
fs.writeFileSync(
  path.resolve(process.cwd(), 'src/art/succubus-attack-source.ts'),
  `// 서큐버스(Succubus) 매혹 키스 공격 키포즈 시안 (${atkQ.outW}x${atkQ.outH}, succubusPalette 공유)\n` +
    `export const succubusAttackRows: string[] = ${JSON.stringify(atkQ.rows, null, 2)}\n`,
  'utf8',
)
console.log('Wrote src/art/succubus-walk-source.ts and src/art/succubus-attack-source.ts')
