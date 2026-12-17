// AI 키포즈 원화(BGR raw 3바이트 배열)를 기준 팔레트(vampirePalette)로 양자화해 _preview/vampire-rig/에 검수 PNG 및 rows JSON을 저장한다.
// 실행 예: node --experimental-strip-types scripts/quantize-keypose.mjs --raw <원화.png> --w 1024 --h 1024 --target-h 100 --out walk-keypose
import { vampirePalette } from '../src/art/vampire-source.ts'
import { hexRgb, writePng, readPngAsBgr } from './pixel-io.mjs'
import fs from 'node:fs'
import path from 'node:path'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'

function arg(name, fallback) {
  const idx = process.argv.indexOf(name)
  return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : fallback
}

const rawPath = arg('--raw', null)
const W = Number(arg('--w', 1024))
const H = Number(arg('--h', 1024))
const targetH = Number(arg('--target-h', 100))
const outName = arg('--out', 'quantized_keypose')
const outDir = path.resolve(process.cwd(), '_preview/vampire-rig')

if (!rawPath || !fs.existsSync(rawPath)) {
  console.error('사용법: node --experimental-strip-types scripts/quantize-keypose.mjs --raw <raw_bgr_path> --w 1024 --h 1024 --target-h 100 --out <name>')
  process.exit(1)
}
fs.mkdirSync(outDir, { recursive: true })

const raw = rawPath.endsWith('.png') ? readPngAsBgr(rawPath) : fs.readFileSync(rawPath) // 원본 PNG(권장) 또는 옛 BGR 덤프
const getRgb = (x, y) => {
  const i = (y * W + x) * 3
  return [raw[i + 2], raw[i + 1], raw[i]]
}

// 1. 4코너 외곽 BFS로 근백색 배경 제거 (내부 흰 치아/눈/프릴 보호)
const bg = new Uint8Array(W * H)
const isNearBg = (r, g, b) => r > 224 && g > 218 && b > 228 && Math.abs(r - b) < 22 && Math.abs(r - g) < 20
const q = new Int32Array(W * H)
let head = 0, tail = 0
for (const [sx, sy] of [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]]) {
  const si = sy * W + sx
  bg[si] = 1
  q[tail++] = si
}
while (head < tail) {
  const ci = q[head++]
  const cx = ci % W, cy = (ci - cx) / W
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = cx + dx, ny = cy + dy
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
    const ni = ny * W + nx
    if (bg[ni]) continue
    const [r, g, b] = getRgb(nx, ny)
    if (isNearBg(r, g, b)) { bg[ni] = 1; q[tail++] = ni }
  }
}

let minX = W, maxX = 0, minY = H, maxY = 0
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  if (!bg[y * W + x]) {
    if (x < minX) minX = x; if (x > maxX) maxX = x
    if (y < minY) minY = y; if (y > maxY) maxY = y
  }
}

const palRgb = vampirePalette.map((hex) => [...hexRgb(hex), hex])
function nearestPalIdx(r, g, b) {
  let best = 0, bestD = Infinity
  for (let i = 0; i < palRgb.length; i++) {
    const dr = r - palRgb[i][0], dg = g - palRgb[i][1], db = b - palRgb[i][2]
    const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

// 2. 타이트 bbox 기준 셀 중앙 60% 샘플링 양자화
const rawW = maxX - minX + 1, rawH = maxY - minY + 1
const pitch = rawH / targetH
const gw = Math.ceil(rawW / pitch)
const gh = targetH
const grid = Array.from({ length: gh }, () => new Array(gw).fill(-1))

for (let gy = 0; gy < gh; gy++) {
  const sy0 = Math.floor(minY + gy * pitch)
  const sy1 = Math.min(maxY + 1, Math.ceil(minY + (gy + 1) * pitch))
  for (let gx = 0; gx < gw; gx++) {
    const sx0 = Math.floor(minX + gx * pitch)
    const sx1 = Math.min(maxX + 1, Math.ceil(minX + (gx + 1) * pitch))
    const cy0 = Math.floor(sy0 + (sy1 - sy0) * 0.2), cy1 = Math.max(cy0 + 1, Math.ceil(sy1 - (sy1 - sy0) * 0.2))
    const cx0 = Math.floor(sx0 + (sx1 - sx0) * 0.2), cx1 = Math.max(cx0 + 1, Math.ceil(sx1 - (sx1 - sx0) * 0.2))
    let fgCount = 0, total = 0
    const counts = new Map()
    for (let sy = cy0; sy < cy1; sy++) for (let sx = cx0; sx < cx1; sx++) {
      total++
      if (bg[sy * W + sx]) continue
      fgCount++
      const [r, g, b] = getRgb(sx, sy)
      const idx = nearestPalIdx(r, g, b)
      counts.set(idx, (counts.get(idx) ?? 0) + 1)
    }
    if (fgCount < total * 0.45) continue
    let bestIdx = -1, bestN = 0
    for (const [idx, n] of counts) if (n > bestN) { bestN = n; bestIdx = idx }
    grid[gy][gx] = bestIdx
  }
}

const rows = grid.map((r) => r.map((idx) => (idx < 0 ? '.' : CHARS[idx])).join(''))
const jsonPath = path.join(outDir, `${outName}-rows.json`)
fs.writeFileSync(jsonPath, JSON.stringify({ w: gw, h: gh, pitch, rows }, null, 2), 'utf8')

// 3. 검수용 4배 확대 PNG 저장
const scale = 4
const pngW = gw * scale, pngH = gh * scale
const rgba = Buffer.alloc(pngW * pngH * 4)
for (let y = 0; y < pngH; y++) for (let x = 0; x < pngW; x++) {
  const idx = grid[Math.floor(y / scale)][Math.floor(x / scale)]
  const di = (y * pngW + x) * 4
  if (idx >= 0) {
    rgba[di] = palRgb[idx][0]; rgba[di + 1] = palRgb[idx][1]; rgba[di + 2] = palRgb[idx][2]; rgba[di + 3] = 255
  } else {
    const checker = ((Math.floor(x / 8) + Math.floor(y / 8)) % 2) === 0 ? 34 : 26
    rgba[di] = checker; rgba[di + 1] = checker - 4; rgba[di + 2] = checker + 8; rgba[di + 3] = 255
  }
}
const pngPath = path.join(outDir, `${outName}-check.png`)
writePng(pngPath, pngW, pngH, rgba)
console.log(`Quantized ${gw}x${gh} (pitch=${pitch.toFixed(2)}) -> ${jsonPath}, ${pngPath}`)
