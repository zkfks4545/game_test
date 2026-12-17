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

// ── 재복원: 칸 전체 면적 다수결 + 위상 탐색 + 외곽선 보호 ──
function restore(img, cell, outline = +(process.argv[4] ?? 0.3)) {
  const cols = Math.ceil(img.fgW / cell) + 1, rowsN = Math.ceil(img.fgH / cell) + 1
  let best = null
  for (const ox of [0, 0.25, 0.5, 0.75]) for (const oy of [0, 0.25, 0.5, 0.75]) {
    let ambiguity = 0; const grid = []
    for (let gy = 0; gy < rowsN; gy++) { const line = []
      for (let gx = 0; gx < cols; gx++) {
        const x0 = img.minX + (gx - ox) * cell, y0 = img.minY + (gy - oy) * cell
        const votes = new Map(); let fg = 0, tot = 0
        for (let y = Math.floor(y0); y < Math.ceil(y0 + cell); y++) for (let x = Math.floor(x0); x < Math.ceil(x0 + cell); x++) {
          if (x < 0 || y < 0 || x >= img.W || y >= img.H) { tot++; continue }
          tot++; if (img.bg[y * img.W + x]) continue
          const [r, g, b, a] = img.getRgba(x, y); if (a < 128) continue
          fg++; const pi = nearestPal(r, g, b); votes.set(pi, (votes.get(pi) ?? 0) + 1) }
        if (fg < tot * 0.4) { line.push(-1); continue }
        let bp = 0, bv = -1; for (const [p, v] of votes) if (v > bv) { bv = v; bp = p }
        if ((votes.get(0) ?? 0) >= fg * outline) bp = 0
        ambiguity += 1 - bv / fg; line.push(bp) }
      grid.push(line) }
    if (!best || ambiguity < best.ambiguity) best = { ambiguity, grid, ox, oy }
  }
  // 빈 테두리 줄 정리 + 1칸 여백
  const g = best.grid
  const rowsUsed = g.map((l, i) => l.some(v => v >= 0) ? i : -1).filter(i => i >= 0)
  const colsUsed = g[0].map((_, x) => g.some(l => l[x] >= 0) ? x : -1).filter(i => i >= 0)
  const [y0, y1, x0, x1] = [rowsUsed[0], rowsUsed.at(-1), colsUsed[0], colsUsed.at(-1)]
  const rows = ['.'.repeat(x1 - x0 + 3)]
  for (let y = y0; y <= y1; y++) rows.push('.' + g[y].slice(x0, x1 + 1).map(v => v < 0 ? '.' : CHARS[v]).join('') + '.')
  rows.push('.'.repeat(x1 - x0 + 3))
  return { rows, ox: best.ox, oy: best.oy }
}
const idleImg = loadMasked('_preview/archer-rig/source/archer-idle-source.png', 910, 1024)
const atkImg = loadMasked('_preview/archer-rig/source/archer-attack-source.png', 1024, 935)
const target = +(process.argv[2] ?? 105)
const cell = idleImg.fgH / target
const idle = restore(idleImg, cell), atk = restore(atkImg, cell)
const out = process.argv[3]
fs.writeFileSync(out + '/restored.json', JSON.stringify({ cell, palette: archerPalette, idle: idle.rows, attack: atk.rows }))
console.log('cell', cell.toFixed(2), 'idle', idle.rows[0].length + 'x' + idle.rows.length, 'phase', idle.ox, idle.oy, 'attack', atk.rows[0].length + 'x' + atk.rows.length)
