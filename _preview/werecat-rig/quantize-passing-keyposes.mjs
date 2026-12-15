// 웨어캣 중간 통과(Passing) 키포즈 원화(werecat-walk-passing-raw.png)를 15색 werecatPalette 로 양자화한다.
// 실행: node --experimental-strip-types _preview/werecat-rig/quantize-passing-keyposes.mjs [--cell-a 9.8] [--cell-b 10.5]
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { werecatPalette } from '../../src/art/werecat-source.ts'
import { writePng, hexRgb } from '../../scripts/pixel-io.mjs'

const OUT_DIR = path.resolve(process.cwd(), '_preview', 'werecat-rig')
const CHARS = 'abcdefghijklmnopqrstuvwxyz'
const palRgb = werecatPalette.map(hexRgb)

function arg(name, fallback) {
  const i = process.argv.indexOf(name)
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback
}

function readPng(filePath) {
  const b = fs.readFileSync(filePath)
  const magic = [137, 80, 78, 71, 13, 10, 26, 10]
  for (let i = 0; i < 8; i++) if (b[i] !== magic[i]) throw new Error(`Not a valid PNG: ${filePath}`)
  let p = 8, w = 0, h = 0, ct = 6
  const idat = []
  while (p < b.length) {
    const len = b.readUInt32BE(p)
    const type = b.toString('ascii', p + 4, p + 8)
    const data = b.subarray(p + 8, p + 8 + len)
    if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9] }
    if (type === 'IDAT') idat.push(data)
    if (type === 'IEND') break
    p += 12 + len
  }
  const bpp = ct === 6 ? 4 : 3
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const out = Buffer.alloc(w * h * 4)
  const stride = w * bpp + 1
  const prev = Buffer.alloc(w * bpp)
  const cur = Buffer.alloc(w * bpp)
  for (let y = 0; y < h; y++) {
    const f = raw[y * stride]
    raw.copy(cur, 0, y * stride + 1, (y + 1) * stride)
    for (let i = 0; i < w * bpp; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, up = prev[i], c = i >= bpp ? prev[i - bpp] : 0
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c)
      cur[i] = (cur[i] + [0, a, up, (a + up) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? up : c][f]) & 255
    }
    for (let x = 0; x < w; x++) {
      const di = (y * w + x) * 4
      out[di] = cur[x * bpp]; out[di + 1] = cur[x * bpp + 1]; out[di + 2] = cur[x * bpp + 2]
      out[di + 3] = bpp === 4 ? cur[x * bpp + 3] : 255
    }
    cur.copy(prev)
  }
  return { w, h, px: out }
}

function removeBackgroundAndSplit(img) {
  const { w, h, px } = img
  const bg = new Uint8Array(w * h)
  const rgbAt = (x, y) => { const i = (y * w + x) * 4; return [px[i], px[i + 1], px[i + 2], px[i + 3]] }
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
    for (let y = 0; y < h; y++) for (let x = xMin; x <= xMax; x++) {
      if (!bg[y * w + x]) {
        if (x < minX) minX = x; if (x > maxX) maxX = x
        if (y < minY) minY = y; if (y > maxY) maxY = y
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
        const cells = [], stack = [si]; seen[si] = 1
        while (stack.length) {
          const ci = stack.pop(); cells.push(ci)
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
  cleanEnclosedPockets(boxA, 'A-Passing')
  cleanEnclosedPockets(boxB, 'B-Passing')
  return { bg, boxA: bboxOf(0, splitX - 1), boxB: bboxOf(splitX, w - 1) }
}

function findBestPhase(img, box, cellSize) {
  const { w, px } = img
  const ex = new Float64Array(box.fgW)
  const ey = new Float64Array(box.fgH)
  for (let y = box.minY; y <= box.maxY; y++) for (let x = box.minX + 1; x <= box.maxX; x++) {
    const i = (y * w + x) * 4, j = (y * w + x - 1) * 4
    if (Math.abs(px[i] - px[j]) + Math.abs(px[i + 1] - px[j + 1]) + Math.abs(px[i + 2] - px[j + 2]) > 80) ex[x - box.minX]++
  }
  for (let y = box.minY + 1; y <= box.maxY; y++) for (let x = box.minX; x <= box.maxX; x++) {
    const i = (y * w + x) * 4, j = ((y - 1) * w + x) * 4
    if (Math.abs(px[i] - px[j]) + Math.abs(px[i + 1] - px[j + 1]) + Math.abs(px[i + 2] - px[j + 2]) > 80) ey[y - box.minY]++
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
  let best = allowOutline ? 0 : 1, bestD = Infinity
  for (let i = allowOutline ? 0 : 1; i < palRgb.length; i++) {
    const [pr, pg, pb] = palRgb[i]
    const d = (r - pr) ** 2 * 0.3 + (g - pg) ** 2 * 0.59 + (b - pb) ** 2 * 0.11
    if (d < bestD) { bestD = d; best = i }
  }
  return best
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

function quantizePose(img, bg, box, cellSize, tag, closeBottomSole = false) {
  const { offX, offY } = findBestPhase(img, box, cellSize)
  const gw = Math.ceil((box.fgW - offX) / cellSize) + 4
  const gh = Math.ceil((box.fgH - offY) / cellSize) + 4
  const grid = Array.from({ length: gh }, () => new Array(gw).fill(-1))
  const { w, h, px } = img

  for (let gy = 2; gy < gh - 2; gy++) {
    const y0 = box.minY + offY + (gy - 2) * cellSize
    const cy0 = Math.max(0, Math.floor(y0 + cellSize * 0.25))
    const cy1 = Math.min(h, Math.max(cy0 + 1, Math.ceil(y0 + cellSize * 0.75)))
    for (let gx = 2; gx < gw - 2; gx++) {
      const x0 = box.minX + offX + (gx - 2) * cellSize
      const cx0 = Math.max(0, Math.floor(x0 + cellSize * 0.25))
      const cx1 = Math.min(w, Math.max(cx0 + 1, Math.ceil(x0 + cellSize * 0.75)))

      let total = 0, fg = 0, darkCnt = 0, sr = 0, sg = 0, sb = 0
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
            darkCnt++; counts.set(0, (counts.get(0) ?? 0) + 1)
          } else {
            sr += r; sg += g; sb += b
            const idx = nearestPalIdx(r, g, b, true)
            counts.set(idx, (counts.get(idx) ?? 0) + 1)
          }
        }
      }
      if (!total || fg < total * 0.46) continue
      const outlineThresh = gy < gh * 0.46 ? 0.42 : 0.35
      if (darkCnt / fg >= outlineThresh) {
        grid[gy][gx] = 0
      } else {
        let bestIdx = -1, bestN = 0
        for (const [idx, n] of counts) if (n > bestN) { bestN = n; bestIdx = idx }
        if (bestIdx < 0) bestIdx = nearestPalIdx(sr / fg, sg / fg, sb / fg, false)
        const mr = sr / fg, mg = sg / fg, mb = sb / fg
        if (gy > gh * 0.5 && bestIdx === 9 && mr - mb > 42 && mg > 185) bestIdx = 13
        grid[gy][gx] = bestIdx
      }
    }
  }

  if (closeBottomSole) {
    let maxY = -1
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (grid[y][x] >= 0) maxY = y
    if (maxY > 0 && maxY + 1 < gh) {
      let nonOutline = 0
      for (let x = 0; x < gw; x++) if (grid[maxY][x] > 0) nonOutline++
      if (nonOutline >= 2) {
        for (let x = 0; x < gw; x++) if (grid[maxY][x] > 0) grid[maxY + 1][x] = 0
      }
    }
  }

  for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) {
    if (grid[y][x] !== 9) continue
    const bgAdj = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => grid[y + dy][x + dx] < 0).length
    const darkAdj = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => [0, 3, 6, 7, 8].includes(grid[y + dy][x + dx])).length
    if (bgAdj >= 2 && darkAdj >= 1 && y > gh * 0.65) grid[y][x] = 0
  }

  const vis = Array.from({ length: gh }, () => new Uint8Array(gw))
  const comps = []
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (grid[y][x] < 0 || vis[y][x]) continue
    const cells = [[x, y]], stack = [[x, y]]; vis[y][x] = 1
    while (stack.length) {
      const [cx, cy] = stack.pop()
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh || vis[ny][nx] || grid[ny][nx] < 0) continue
        vis[ny][nx] = 1; cells.push([nx, ny]); stack.push([nx, ny])
      }
    }
    comps.push(cells)
  }
  comps.sort((a, b) => b.length - a.length)
  for (let i = 1; i < comps.length; i++) if (comps[i].length < 15) for (const [cx, cy] of comps[i]) grid[cy][cx] = -1

  let minX = gw, maxX = -1, minY = gh, maxY = -1
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (grid[y][x] >= 0) {
      if (x < minX) minX = x; if (x > maxX) maxX = x
      if (y < minY) minY = y; if (y > maxY) maxY = y
    }
  }
  const cw = maxX - minX + 1, ch = maxY - minY + 1
  const cropped = Array.from({ length: ch }, (_, y) => Array.from({ length: cw }, (_, x) => grid[minY + y][minX + x]))
  const widths = cropped.map((r) => r.filter((v) => v >= 0).length)
  const headMaxW = Math.max(...widths.slice(0, Math.floor(ch * 0.55)))
  console.log(`[${tag}] cellSize=${cellSize.toFixed(2)} -> ${cw}x${ch} (comps=${compsCount(cropped)}, headMaxW=${headMaxW})`)
  return { w: cw, h: ch, grid: cropped }
}

function saveZoom(q, name) {
  const S = 6, pad = 4
  const W = (q.w + pad * 2) * S, H = (q.h + pad * 2) * S
  const buf = Buffer.alloc(W * H * 4)
  for (let i = 0; i < W * H; i++) { buf[i * 4] = 26; buf[i * 4 + 1] = 20; buf[i * 4 + 2] = 36; buf[i * 4 + 3] = 255 }
  for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) {
    const idx = q.grid[y][x]; if (idx < 0) continue
    const [r, g, b] = palRgb[idx]
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
      const p = (((pad + y) * S + sy) * W + (pad + x) * S + sx) * 4
      buf[p] = r; buf[p + 1] = g; buf[p + 2] = b
    }
  }
  writePng(path.join(OUT_DIR, name), W, H, buf)
}

const rawPngPath = path.join(OUT_DIR, 'werecat-walk-passing-raw.png')
const img = readPng(rawPngPath)
const { bg, boxA, boxB } = removeBackgroundAndSplit(img)
console.log(`Raw passing bbox A: ${boxA.fgW}x${boxA.fgH} | Raw passing bbox B: ${boxB.fgW}x${boxB.fgH}`)

const cellSizeA = Number(arg('--cell-a', 9.8))
const cellSizeB = Number(arg('--cell-b', 10.5))
const qA = quantizePose(img, bg, boxA, cellSizeA, 'A-Passing', true)
const qB = quantizePose(img, bg, boxB, cellSizeB, 'B-Passing', true)

saveZoom(qA, 'walk-passing-a-quantized.png')
saveZoom(qB, 'walk-passing-b-quantized.png')

const gridToLeft = (grid) => grid.map((r) => [...r].reverse().map((v) => (v < 0 ? '.' : CHARS[v])).join(''))
fs.writeFileSync(path.join(OUT_DIR, 'walk-passing-rows.json'), JSON.stringify({
  cellSizeA,
  cellSizeB,
  passingA: { w: qA.w, h: qA.h, rows: gridToLeft(qA.grid) },
  passingB: { w: qB.w, h: qB.h, rows: gridToLeft(qB.grid) },
}, null, 2), 'utf8')
console.log('Saved walk-passing-rows.json & quantized preview PNGs.')
