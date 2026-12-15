// 웨어캣 이동 키포즈 원화(werecat-walk-keyposes-raw.png)를 15색 werecatPalette 로 양자화하고
// A안(이족 활보) · B안(낮은 맹수 질주) 검수 이미지를 생성한다.
// 실행: node --experimental-strip-types _preview/werecat-rig/quantize-walk-keyposes.mjs [--cell-a 9.8] [--cell-b 10.5]
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { werecatPalette } from '../../src/art/werecat-source.ts'
import { werecatRig } from '../../src/art/werecat-rig.ts'
import { writePng, hexRgb, normHex } from '../../scripts/pixel-io.mjs'

const OUT_DIR = path.resolve(process.cwd(), '_preview', 'werecat-rig')
const CHARS = 'abcdefghijklmnopqrstuvwxyz'
const palRgb = werecatPalette.map(hexRgb)

function arg(name, fallback) {
  const i = process.argv.indexOf(name)
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback
}

// ── PNG 디코더 (비interlaced RGB/RGBA) ──────────────────────────────────────
function readPng(filePath) {
  const b = fs.readFileSync(filePath)
  const magic = [137, 80, 78, 71, 13, 10, 26, 10]
  for (let i = 0; i < 8; i++) {
    if (b[i] !== magic[i]) throw new Error(`Not a valid PNG: ${filePath}`)
  }
  let p = 8, w = 0, h = 0, ct = 6
  const idat = []
  while (p < b.length) {
    const len = b.readUInt32BE(p)
    const type = b.toString('ascii', p + 4, p + 8)
    const data = b.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      ct = data[9]
    }
    if (type === 'IDAT') idat.push(data)
    if (type === 'IEND') break
    p += 12 + len
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : (() => { throw new Error(`Unsupported PNG color type: ${ct}`) })()
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const out = Buffer.alloc(w * h * 4)
  const stride = w * bpp + 1
  const prev = Buffer.alloc(w * bpp)
  const cur = Buffer.alloc(w * bpp)
  for (let y = 0; y < h; y++) {
    const f = raw[y * stride]
    raw.copy(cur, 0, y * stride + 1, (y + 1) * stride)
    for (let i = 0; i < w * bpp; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0
      const up = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      const pa = Math.abs(up - c)
      const pb = Math.abs(a - c)
      const pc = Math.abs(a + up - 2 * c)
      const pred = [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f]
      cur[i] = (cur[i] + pred) & 255
    }
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4
      out[di] = cur[x * bpp]
      out[di + 1] = cur[x * bpp + 1]
      out[di + 2] = cur[x * bpp + 2]
      out[di + 3] = bpp === 4 ? cur[x * bpp + 3] : 255
    }
    cur.copy(prev)
  }
  return { w, h, px: out }
}

// ── 배경 제거 & 좌/우 캐릭터 분리 ──────────────────────────────────────────
function removeBackgroundAndSplit(img) {
  const { w, h, px } = img
  const bg = new Uint8Array(w * h)
  const rgbAt = (x, y) => {
    const i = (y * w + x) * 4
    return [px[i], px[i + 1], px[i + 2], px[i + 3]]
  }
  const isNearWhite = (r, g, b, a) => a < 128 || (r > 228 && g > 228 && b > 228)

  const q = new Int32Array(w * h)
  let qh = 0, qt = 0
  const seed = (x, y) => {
    const idx = y * w + x
    if (bg[idx]) return
    const [r, g, b, a] = rgbAt(x, y)
    if (isNearWhite(r, g, b, a)) { bg[idx] = 1; q[qt++] = idx }
  }
  for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1) }
  for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y) }
  while (qh < qt) {
    const idx = q[qh++]
    const x = idx % w, y = (idx - x) / w
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
      const ni = ny * w + nx
      if (bg[ni]) continue
      const [r, g, b, a] = rgbAt(nx, ny)
      if (isNearWhite(r, g, b, a)) { bg[ni] = 1; q[qt++] = ni }
    }
  }

  const colEmpty = new Uint8Array(w)
  for (let x = 0; x < w; x++) {
    let anyFg = false
    for (let y = 0; y < h; y++) if (!bg[y * w + x]) { anyFg = true; break }
    if (!anyFg) colEmpty[x] = 1
  }
  let bestRunStart = -1, bestRunLen = 0, runStart = -1
  for (let x = Math.floor(w * 0.25); x <= Math.floor(w * 0.75); x++) {
    if (colEmpty[x]) {
      if (runStart < 0) runStart = x
    } else if (runStart >= 0) {
      if (x - runStart > bestRunLen) { bestRunLen = x - runStart; bestRunStart = runStart }
      runStart = -1
    }
  }
  const splitX = bestRunStart >= 0 ? Math.floor(bestRunStart + bestRunLen / 2) : Math.floor(w / 2)

  const bboxOf = (xMin, xMax) => {
    let minX = w, maxX = -1, minY = h, maxY = -1
    for (let y = 0; y < h; y++) {
      for (let x = xMin; x <= xMax; x++) {
        if (!bg[y * w + x]) {
          if (x < minX) minX = x; if (x > maxX) maxX = x
          if (y < minY) minY = y; if (y > maxY) maxY = y
        }
      }
    }
    return { minX, maxX, minY, maxY, fgW: maxX - minX + 1, fgH: maxY - minY + 1 }
  }

  const cleanEnclosedPockets = (box, tag) => {
    const seen = new Uint8Array(w * h)
    const isPureWhite = (r, g, b) => r > 243 && g > 243 && b > 243 && Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b)) < 9
    for (let y = box.minY; y <= box.maxY; y++) {
      for (let x = box.minX; x <= box.maxX; x++) {
        const si = y * w + x
        if (bg[si] || seen[si]) continue
        const [r, g, b] = rgbAt(x, y)
        if (!isPureWhite(r, g, b)) continue
        const cells = [], stack = [si]
        seen[si] = 1
        while (stack.length) {
          const ci = stack.pop()
          cells.push(ci)
          const cx = ci % w, cy = (ci - cx) / w
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy
            if (nx < box.minX || nx > box.maxX || ny < box.minY || ny > box.maxY) continue
            const ni = ny * w + nx
            if (bg[ni] || seen[ni]) continue
            const [nr, ng, nb] = rgbAt(nx, ny)
            if (isPureWhite(nr, ng, nb)) { seen[ni] = 1; stack.push(ni) }
          }
        }
        if (cells.length >= 60) {
          for (const ci of cells) bg[ci] = 1
          console.log(`  [${tag}] removed enclosed white pocket (${cells.length} raw px)`)
        }
      }
    }
  }

  const boxA = bboxOf(0, splitX - 1)
  const boxB = bboxOf(splitX, w - 1)
  cleanEnclosedPockets(boxA, 'A')
  cleanEnclosedPockets(boxB, 'B')
  return { bg, boxA: bboxOf(0, splitX - 1), boxB: bboxOf(splitX, w - 1) }
}

/** 주어진 cellSize 에 가장 잘 맞는 서브픽셀 격자 시작 오프셋 찾기 */
function findBestPhase(img, box, cellSize) {
  const { w, px } = img
  const ex = new Float64Array(box.fgW)
  const ey = new Float64Array(box.fgH)
  for (let y = box.minY; y <= box.maxY; y++) {
    for (let x = box.minX + 1; x <= box.maxX; x++) {
      const i = (y * w + x) * 4, j = (y * w + x - 1) * 4
      if (Math.abs(px[i] - px[j]) + Math.abs(px[i + 1] - px[j + 1]) + Math.abs(px[i + 2] - px[j + 2]) > 80) ex[x - box.minX]++
    }
  }
  for (let y = box.minY + 1; y <= box.maxY; y++) {
    for (let x = box.minX; x <= box.maxX; x++) {
      const i = (y * w + x) * 4, j = ((y - 1) * w + x) * 4
      if (Math.abs(px[i] - px[j]) + Math.abs(px[i + 1] - px[j + 1]) + Math.abs(px[i + 2] - px[j + 2]) > 80) ey[y - box.minY]++
    }
  }
  const bestOff = (arr) => {
    let offBest = 0, sBest = -1
    for (let off = 0; off < cellSize; off += 0.2) {
      let s = 0, cnt = 0
      for (let g = off; g < arr.length; g += cellSize) {
        const ig = Math.round(g)
        s += (arr[ig] || 0) + 0.35 * ((arr[ig - 1] || 0) + (arr[ig + 1] || 0))
        cnt++
      }
      if (cnt && s / cnt > sBest) { sBest = s / cnt; offBest = off }
    }
    return offBest
  }
  return { offX: bestOff(ex), offY: bestOff(ey) }
}

function nearestPalIdx(r, g, b, allowOutline = true) {
  let best = allowOutline ? 0 : 1
  let bestD = Infinity
  for (let i = allowOutline ? 0 : 1; i < palRgb.length; i++) {
    const [pr, pg, pb] = palRgb[i]
    const d = (r - pr) ** 2 * 0.3 + (g - pg) ** 2 * 0.59 + (b - pb) ** 2 * 0.11
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

function quantizePose(img, bg, box, cellSize, tag, closeBottomSole = false) {
  const { offX, offY } = findBestPhase(img, box, cellSize)
  const gw = Math.ceil((box.fgW - offX) / cellSize) + 4
  const gh = Math.ceil((box.fgH - offY) / cellSize) + 4
  const grid = Array.from({ length: gh }, () => new Array(gw).fill(-1))
  const { w, h, px } = img

  for (let gy = 2; gy < gh - 2; gy++) {
    const y0 = box.minY + offY + (gy - 2) * cellSize
    const y1 = y0 + cellSize
    const cy0 = Math.max(0, Math.floor(y0 + cellSize * 0.25))
    const cy1 = Math.min(h, Math.max(cy0 + 1, Math.ceil(y1 - cellSize * 0.25)))
    for (let gx = 2; gx < gw - 2; gx++) {
      const x0 = box.minX + offX + (gx - 2) * cellSize
      const x1 = x0 + cellSize
      const cx0 = Math.max(0, Math.floor(x0 + cellSize * 0.25))
      const cx1 = Math.min(w, Math.max(cx0 + 1, Math.ceil(x1 - cellSize * 0.25)))

      let total = 0, fg = 0, darkCnt = 0
      let sr = 0, sg = 0, sb = 0
      const counts = new Map()
      for (let sy = cy0; sy < cy1; sy++) {
        for (let sx = cx0; sx < cx1; sx++) {
          total++
          if (bg[sy * w + sx]) continue
          const pi = (sy * w + sx) * 4
          const r = px[pi], g = px[pi + 1], b = px[pi + 2]
          if (r > 235 && g > 225 && b > 230) continue
          fg++
          if (r < 62 && g < 44 && b < 58) {
            darkCnt++
            counts.set(0, (counts.get(0) ?? 0) + 1)
          } else {
            sr += r; sg += g; sb += b
            const idx = nearestPalIdx(r, g, b, true)
            counts.set(idx, (counts.get(idx) ?? 0) + 1)
          }
        }
      }
      if (!total || fg < total * 0.46) continue
      // 얼굴(눈·입) 안쪽은 0.42로 1px 선만 선명하게 남기고, 몸체·사지 외곽은 0.35로 외곽선 끊김 방지
      const outlineThresh = gy < gh * 0.46 ? 0.42 : 0.35
      if (darkCnt / fg >= outlineThresh) {
        grid[gy][gx] = 0
      } else {
        let bestIdx = -1, bestN = 0
        for (const [idx, n] of counts) if (n > bestN) { bestN = n; bestIdx = idx }
        if (bestIdx < 0) bestIdx = nearestPalIdx(sr / fg, sg / fg, sb / fg, false)
        // 금장 버클/고리 보정 (얼굴 아래 몸통·벨트 구간의 노랑기 강한 하이라이트 -> n #f8d490)
        const mr = sr / fg, mg = sg / fg, mb = sb / fg
        if (gy > gh * 0.5 && bestIdx === 9 && mr - mb > 42 && mg > 185) bestIdx = 13
        grid[gy][gx] = bestIdx
      }
    }
  }

  // B안 바닥에 짤린 부츠 밑창 1px 외곽선 마감 (필요 시)
  if (closeBottomSole) {
    let maxY = -1
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (grid[y][x] >= 0) maxY = y
    if (maxY > 0 && maxY + 1 < gh) {
      for (let x = 0; x < gw; x++) {
        if (grid[maxY][x] > 0) grid[maxY + 1][x] = 0
      }
    }
  }

  // 외곽 JPEG 흰 번짐 정리: 배경(>=2면)과 맞닿은 고립 밝은 크림색(j=9) 점이 어두운 의상/부츠/꼬리 위에 혼자 튀면 투명/외곽으로 정리
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      if (grid[y][x] !== 9) continue
      const bgAdj = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => grid[y + dy][x + dx] < 0).length
      const darkAdj = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => [0, 3, 6, 7, 8].includes(grid[y + dy][x + dx])).length
      if (bgAdj >= 2 && darkAdj >= 1 && y > gh * 0.65) grid[y][x] = 0
    }
  }

  // 주 전경 외 고립 잡티(<15px 덩어리) 제거
  const vis = Array.from({ length: gh }, () => new Uint8Array(gw))
  const comps = []
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (grid[y][x] < 0 || vis[y][x]) continue
    const cells = [[x, y]], stack = [[x, y]]
    vis[y][x] = 1
    while (stack.length) {
      const [cx, cy] = stack.pop()
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh || vis[ny][nx] || grid[ny][nx] < 0) continue
        vis[ny][nx] = 1
        cells.push([nx, ny])
        stack.push([nx, ny])
      }
    }
    comps.push(cells)
  }
  comps.sort((a, b) => b.length - a.length)
  for (let i = 1; i < comps.length; i++) {
    if (comps[i].length < 15) for (const [cx, cy] of comps[i]) grid[cy][cx] = -1
  }

  let minX = gw, maxX = -1, minY = gh, maxY = -1
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (grid[y][x] >= 0) {
      if (x < minX) minX = x; if (x > maxX) maxX = x
      if (y < minY) minY = y; if (y > maxY) maxY = y
    }
  }
  const cw = maxX - minX + 1
  const ch = maxY - minY + 1
  const cropped = Array.from({ length: ch }, (_, y) =>
    Array.from({ length: cw }, (_, x) => grid[minY + y][minX + x]),
  )

  console.log(`[${tag}] cellSize=${cellSize.toFixed(2)} (phase=${offX.toFixed(1)},${offY.toFixed(1)}) -> ${cw}x${ch} (comps=${compsCount(cropped)})`)
  return { w: cw, h: ch, grid: cropped }
}

function compsCount(grid) {
  const h = grid.length, w = grid[0].length
  const vis = Array.from({ length: h }, () => new Uint8Array(w))
  let n = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (grid[y][x] < 0 || vis[y][x]) continue
    n++
    const stack = [[x, y]]; vis[y][x] = 1
    while (stack.length) {
      const [cx, cy] = stack.pop()
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || vis[ny][nx] || grid[ny][nx] < 0) continue
        vis[ny][nx] = 1; stack.push([nx, ny])
      }
    }
  }
  return n
}

function gridToLeftFacingRows(grid) {
  return grid.map((r) => [...r].reverse().map((idx) => (idx < 0 ? '.' : CHARS[idx])).join(''))
}

// ── PNG 합성 헬퍼 ──────────────────────────────────────────────────────────
const BG = [26, 20, 36]
function makeImg(W, H, bg = BG) {
  const buf = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) {
    buf[i * 4] = bg[0]; buf[i * 4 + 1] = bg[1]; buf[i * 4 + 2] = bg[2]; buf[i * 4 + 3] = 255
  }
  const put = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return
    const p = (y * W + x) * 4
    buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = 255
  }
  const rect = (x, y, w, h, col) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, col)
  }
  return { buf, put, rect, W, H }
}

function drawGrid(img, grid, ox, oy, scale) {
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      const idx = grid[y][x]
      if (idx < 0) continue
      img.rect(ox + x * scale, oy + y * scale, scale, scale, palRgb[idx])
    }
  }
}

function rigPxToGrid(px, fw, fh, flip = true) {
  let minX = fw, maxX = -1, minY = fh, maxY = -1
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
    if (px[y * fw + x]) {
      const dx = flip ? fw - 1 - x : x
      if (dx < minX) minX = dx; if (dx > maxX) maxX = dx
      if (y < minY) minY = y; if (y > maxY) maxY = y
    }
  }
  const hexMap = new Map(werecatPalette.map((h, i) => [h.toLowerCase(), i]))
  const out = Array.from({ length: maxY - minY + 1 }, () => new Array(maxX - minX + 1).fill(-1))
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const sx = flip ? fw - 1 - x : x
      const c = px[y * fw + sx]
      if (c) out[y - minY][x - minX] = hexMap.get(normHex(c)) ?? 0
    }
  }
  return out
}

function drawGrid1x(img, grid, ox, oy, scale = 60 / 72) {
  const gh = grid.length, gw = grid[0].length
  const outW = Math.round(gw * scale), outH = Math.round(gh * scale)
  for (let y = 0; y < outH; y++) {
    const sy = Math.min(gh - 1, Math.floor(y / scale))
    for (let x = 0; x < outW; x++) {
      const sx = Math.min(gw - 1, Math.floor(x / scale))
      const idx = grid[sy][sx]
      if (idx >= 0) img.put(ox + x, oy + y, palRgb[idx])
    }
  }
}

// ── 실행 ──────────────────────────────────────────────────────────────────
const rawPngPath = path.join(OUT_DIR, 'werecat-walk-keyposes-raw.png')
const img = readPng(rawPngPath)
const { bg, boxA, boxB } = removeBackgroundAndSplit(img)
console.log(`Raw bbox A: ${boxA.fgW}x${boxA.fgH} | Raw bbox B: ${boxB.fgW}x${boxB.fgH}`)

// A안: 달리기 중이라 굽힌 다리 감안, 머리 크기(~40px)가 Idle과 1:1 되도록 cellA = 9.8
// B안: 원화의 네이티브 10.5 피치에 정확히 스냅해 1:1 머리 크기와 선명한 1px 눈·외곽선 확보
const cellSizeA = Number(arg('--cell-a', 9.8))
const cellSizeB = Number(arg('--cell-b', 10.5))

const qA = quantizePose(img, bg, boxA, cellSizeA, 'A', false)
const qB = quantizePose(img, bg, boxB, cellSizeB, 'B', true)

const measureHeadBand = (grid, label) => {
  const widths = grid.map((r) => r.filter((v) => v >= 0).length)
  const topMax = Math.max(...widths.slice(0, Math.floor(grid.length * 0.55)))
  const peakRow = widths.indexOf(topMax)
  console.log(`  [${label}] size=${grid[0].length}x${grid.length} | headMaxW=${topMax} at y=${peakRow}`)
}
const idleGrid = rigPxToGrid(werecatRig.render(werecatRig.animation('idle').poses[0]), werecatRig.frameW, werecatRig.frameH)
const walkGrid = rigPxToGrid(werecatRig.render(werecatRig.animation('walk').poses[0]), werecatRig.frameW, werecatRig.frameH)
const atkGrid  = rigPxToGrid(werecatRig.render(werecatRig.animation('attack').poses[2]), werecatRig.frameW, werecatRig.frameH)

measureHeadBand(idleGrid, 'Idle')
measureHeadBand(qA.grid, 'A')
measureHeadBand(qB.grid, 'B')

const saveZoom = (q, name) => {
  const S = 6, pad = 4
  const im = makeImg((q.w + pad * 2) * S, (q.h + pad * 2) * S)
  drawGrid(im, q.grid, pad * S, pad * S, S)
  writePng(path.join(OUT_DIR, name), im.W, im.H, im.buf)
}
saveZoom(qA, 'walk-keypose-a-quantized.png')
saveZoom(qB, 'walk-keypose-b-quantized.png')

const compareItems = [
  { label: '기존 대기', grid: idleGrid },
  { label: '기존 걷기 F0', grid: walkGrid },
  { label: 'A안 · 이족 활보', grid: qA.grid },
  { label: 'B안 · 낮은 맹수 질주', grid: qB.grid },
  { label: '기존 공격 F2', grid: atkGrid },
]
{
  const S = 5
  const maxW = Math.max(...compareItems.map((it) => it.grid[0].length))
  const maxH = Math.max(...compareItems.map((it) => it.grid.length))
  const cellW = maxW * S + 18
  const ground5 = 14 + maxH * S
  const row1Y = ground5 + 22
  const ground1 = row1Y + Math.round(maxH * (60 / 72))
  const W = compareItems.length * cellW + 16
  const H = ground1 + 16
  const cmp = makeImg(W, H)

  cmp.rect(8, ground5, W - 16, 1, [105, 88, 140])
  cmp.rect(8, ground1, W - 16, 1, [105, 88, 140])

  compareItems.forEach((it, idx) => {
    const gw = it.grid[0].length, gh = it.grid.length
    const ox5 = 8 + idx * cellW + Math.round((cellW - gw * S) / 2)
    drawGrid(cmp, it.grid, ox5, ground5 - gh * S, S)

    const sw1 = Math.round(gw * (60 / 72)), sh1 = Math.round(gh * (60 / 72))
    const ox1 = 8 + idx * cellW + Math.round((cellW - sw1) / 2)
    drawGrid1x(cmp, it.grid, ox1, ground1 - sh1, 60 / 72)
  })
  writePng(path.join(OUT_DIR, 'walk-proposals-compare.png'), W, H, cmp.buf)
}

const rowsOut = {
  cellSizeA,
  cellSizeB,
  proposalA: { w: qA.w, h: qA.h, rows: gridToLeftFacingRows(qA.grid) },
  proposalB: { w: qB.w, h: qB.h, rows: gridToLeftFacingRows(qB.grid) },
}
fs.writeFileSync(path.join(OUT_DIR, 'walk-keyposes-rows.json'), JSON.stringify(rowsOut, null, 2), 'utf8')

const htmlItems = compareItems.map((it) => ({
  label: it.label,
  w: it.grid[0].length,
  h: it.grid.length,
  rows: it.grid.map((r) => r.map((v) => (v < 0 ? null : werecatPalette[v]))),
}))
const html = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><title>웨어캣 이동 키포즈 시안 비교 (1단계)</title>
<style>
  body{margin:0;padding:22px 28px 48px;background:#161022;color:#f3e6f6;font-family:"Malgun Gothic",system-ui,sans-serif}
  h1{margin:0 0 6px;font-size:20px} h2{margin:24px 0 10px;font-size:15px;color:#f2c14e}
  p.lead{margin:0 0 14px;color:#b7a8c9;font-size:13px}
  .strip{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end}
  .card{background:#221933;border:1px solid #443366;border-radius:8px;padding:12px;display:grid;gap:8px;justify-items:center}
  .card h3{margin:0;font-size:13px;color:#f7d7ff}
  canvas,img{image-rendering:pixelated;background:#261e36;border:1px solid #3c2e58}
  button{font:inherit;font-size:12px;padding:5px 10px;border-radius:6px;cursor:pointer;background:#2a1f3d;color:#eee;border:1px solid #4f3d72}
  button.on{background:#6e244c;border-color:#f2c14e}
</style></head><body>
<h1>웨어캣 이동 키포즈 시안 비교 — A안(이족 활보) vs B안(낮은 맹수 질주)</h1>
<p class="lead">모든 캐릭터가 동일한 바닥 기준선(60/72 전투 배율 · 5배 확대) 위에 놓여 있어 키·체형·자세 높낮이를 바로 비교할 수 있습니다.</p>
<div style="margin-bottom:12px"><button id="gridBtn">도트 격자 표시</button></div>
<div class="strip" id="strip"></div>
<h2>생성된 키포즈 원화 시트 (15색 양자화 전 원본)</h2>
<img src="./werecat-walk-keyposes-raw.png" style="max-width:960px;background:#fff;image-rendering:auto">
<script>
const ITEMS = ${JSON.stringify(htmlItems)};
const maxH = Math.max(...ITEMS.map(x => x.h));
const S = 5;
let showGrid = false;
const strip = document.getElementById('strip');
const draws = ITEMS.map((it) => {
  const card = document.createElement('div'); card.className = 'card';
  const h3 = document.createElement('h3'); h3.textContent = it.label + ' (' + it.w + '×' + it.h + ')';
  const row = document.createElement('div'); row.style.display = 'flex'; row.style.gap = '10px'; row.style.alignItems = 'flex-end';
  const c5 = document.createElement('canvas'); c5.width = (it.w + 4) * S; c5.height = (maxH + 4) * S;
  const c1 = document.createElement('canvas'); c1.width = Math.round((it.w + 4) * 60 / 72); c1.height = Math.round((maxH + 4) * 60 / 72);
  row.append(c5, c1); card.append(h3, row); strip.appendChild(card);
  return { it, c5: c5.getContext('2d'), c1: c1.getContext('2d') };
});
function render() {
  draws.forEach(({ it, c5, c1 }) => {
    const g5 = c5.canvas.height - 2 * S;
    c5.clearRect(0, 0, c5.canvas.width, c5.canvas.height);
    c5.fillStyle = '#5a4a78'; c5.fillRect(0, g5, c5.canvas.width, 1);
    const ox5 = 2 * S, oy5 = g5 - it.h * S;
    for (let y = 0; y < it.h; y++) for (let x = 0; x < it.w; x++) {
      const col = it.rows[y][x]; if (!col) continue;
      c5.fillStyle = col; c5.fillRect(ox5 + x * S, oy5 + y * S, S, S);
    }
    if (showGrid) {
      c5.strokeStyle = 'rgba(0,220,130,0.22)'; c5.lineWidth = 1;
      for (let x = 0; x <= c5.canvas.width; x += S) { c5.beginPath(); c5.moveTo(x+0.5,0); c5.lineTo(x+0.5,c5.canvas.height); c5.stroke(); }
      for (let y = 0; y <= c5.canvas.height; y += S) { c5.beginPath(); c5.moveTo(0,y+0.5); c5.lineTo(c5.canvas.width,y+0.5); c5.stroke(); }
    }
    const sc = 60 / 72, g1 = c1.canvas.height - 2;
    c1.clearRect(0, 0, c1.canvas.width, c1.canvas.height);
    c1.fillStyle = '#5a4a78'; c1.fillRect(0, g1, c1.canvas.width, 1);
    const sw = Math.round(it.w * sc), sh = Math.round(it.h * sc);
    const ox1 = Math.round((c1.canvas.width - sw) / 2), oy1 = g1 - sh;
    for (let y = 0; y < sh; y++) {
      const sy = Math.min(it.h - 1, Math.floor(y / sc));
      for (let x = 0; x < sw; x++) {
        const sx = Math.min(it.w - 1, Math.floor(x / sc));
        const col = it.rows[sy][sx]; if (!col) continue;
        c1.fillStyle = col; c1.fillRect(ox1 + x, oy1 + y, 1, 1);
      }
    }
  });
}
render();
document.getElementById('gridBtn').onclick = (e) => { showGrid = !showGrid; e.target.className = showGrid ? 'on' : ''; render(); };
</script></body></html>`
fs.writeFileSync(path.join(OUT_DIR, 'walk-proposals-preview.html'), html, 'utf8')
console.log('Done! Emitted calibrated comparison, quantized PNGs, JSON, and HTML preview.')
