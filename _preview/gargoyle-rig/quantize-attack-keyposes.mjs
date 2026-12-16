// A안(급강하)·B안(제자리 대스윙) 공격 키포즈 원화(_preview/gargoyle-rig/gargoyle-attack-keyposes-raw.png)를
// 기준 원화(gargoyle-source.ts)와 동일한 21색 gargoylePalette 및 도트 밀도로 양자화한다.
// 실행: node --experimental-strip-types _preview/gargoyle-rig/quantize-attack-keyposes.mjs [--cell-a 7.8] [--cell-b 8.3]
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { gargoylePalette, gargoyleRows } from '../../src/art/gargoyle-source.ts'
import { writePng, hexRgb } from '../../scripts/pixel-io.mjs'

const ROOT = process.cwd()
const OUT_DIR = path.join(ROOT, '_preview', 'gargoyle-rig')
const RAW_PNG = path.join(OUT_DIR, 'gargoyle-attack-keyposes-raw.png')
const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const palRgb = gargoylePalette.map(hexRgb)

function arg(name, fallback) {
  const i = process.argv.indexOf(name)
  return i >= 0 && i + 1 < process.argv.length ? Number(process.argv[i + 1]) : fallback
}

const CELL_A = arg('--cell-a', 7.7)
const CELL_B = arg('--cell-b', 7.6)

function readPng(filePath) {
  const b = fs.readFileSync(filePath)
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
      const a = i >= bpp ? cur[i - bpp] : 0
      const up = prev[i]
      const c = i >= bpp ? prev[i - bpp] : 0
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c)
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

  let splitX = Math.floor(w / 2)
  for (let x = Math.floor(w * 0.42); x <= Math.floor(w * 0.58); x++) {
    let empty = true
    for (let y = 0; y < h; y++) if (!bg[y * w + x]) { empty = false; break }
    if (empty) { splitX = x; break }
  }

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

  // 눈 흰자/이빨이 아닌 닫힌 배경 흰 구멍(날개·꼬리·팔 사이)만 제거
  const cleanEnclosedPockets = (box, tag) => {
    const seen = new Uint8Array(w * h)
    const isPureWhite = (r, g, b) => r > 240 && g > 240 && b > 240 && Math.max(Math.abs(r - g), Math.abs(r - b), Math.abs(g - b)) < 12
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
        // 눈 흰자는 보통 ~40~140px, 팔·날개·꼬리 사이는 더 크거나 외곽에 인접
        if (cells.length >= 160) {
          for (const ci of cells) bg[ci] = 1
          console.log(`  [${tag}] removed enclosed white pocket (${cells.length} raw px)`)
        }
      }
    }
  }

  const boxA = bboxOf(0, splitX - 1)
  const boxB = bboxOf(splitX + 1, w - 1)
  cleanEnclosedPockets(boxA, 'A')
  cleanEnclosedPockets(boxB, 'B')
  return { bg, boxA: bboxOf(0, splitX - 1), boxB: bboxOf(splitX + 1, w - 1) }
}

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
    for (let off = 0; off < cellSize; off += 0.25) {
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
  const lum = 0.299 * r + 0.587 * g + 0.114 * b
  let best = allowOutline ? 0 : 1
  let bestD = Infinity
  for (let i = allowOutline ? 0 : 1; i < palRgb.length; i++) {
    const [pr, pg, pb] = palRgb[i]
    const plum = 0.299 * pr + 0.587 * pg + 0.114 * pb
    const dr = r - pr, dg = g - pg, db = b - pb
    const dlum = lum - plum
    let d = dr * dr * 0.30 + dg * dg * 0.45 + db * db * 0.25 + dlum * dlum * 0.45
    if (i === 17 && (r < 220 || Math.max(r, g, b) - Math.min(r, g, b) > 26)) d += 1200
    if (i === 18 && r - Math.max(g, b) < 50) d += 1400
    if ((i === 19 || i === 20) && (r - b < 38 || g - b < 18)) d += 1200
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

function quantizePose(img, bg, box, cellSize, tag) {
  const { offX, offY } = findBestPhase(img, box, cellSize)
  const gw = Math.ceil((box.fgW - offX) / cellSize) + 4
  const gh = Math.ceil((box.fgH - offY) / cellSize) + 4
  const grid = Array.from({ length: gh }, () => new Array(gw).fill(-1))
  const { w, h, px } = img

  for (let gy = 2; gy < gh - 2; gy++) {
    const y0 = box.minY + offY + (gy - 2) * cellSize
    const y1 = y0 + cellSize
    const cy0 = Math.max(0, Math.floor(y0 + cellSize * 0.18))
    const cy1 = Math.min(h, Math.max(cy0 + 1, Math.ceil(y1 - cellSize * 0.18)))
    for (let gx = 2; gx < gw - 2; gx++) {
      const x0 = box.minX + offX + (gx - 2) * cellSize
      const x1 = x0 + cellSize
      const cx0 = Math.max(0, Math.floor(x0 + cellSize * 0.18))
      const cx1 = Math.min(w, Math.max(cx0 + 1, Math.ceil(x1 - cellSize * 0.18)))

      let total = 0, fg = 0, darkCnt = 0, redCnt = 0, whiteCnt = 0, goldCnt = 0
      let sr = 0, sg = 0, sb = 0
      const counts = new Map()
      for (let sy = cy0; sy < cy1; sy++) {
        for (let sx = cx0; sx < cx1; sx++) {
          total++
          if (bg[sy * w + sx]) continue
          const pi = (sy * w + sx) * 4
          const r = px[pi], g = px[pi + 1], b = px[pi + 2]
          if (r > 238 && g > 235 && b > 236 && (sy - box.minY > box.fgH * 0.7 || sx - box.minX > box.fgW * 0.6)) continue
          fg++
          const lum = 0.299 * r + 0.587 * g + 0.114 * b
          if (lum < 44) {
            darkCnt++
            counts.set(0, (counts.get(0) ?? 0) + 1)
          } else {
            sr += r; sg += g; sb += b
            if (r > 170 && g < 85 && b < 85) redCnt++
            if (r > 225 && g > 220 && b > 218 && Math.max(r, g, b) - Math.min(r, g, b) < 25) whiteCnt++
            if (r > 135 && g > 90 && b < 95 && r - b > 45) goldCnt++
            const idx = nearestPalIdx(r, g, b, true)
            counts.set(idx, (counts.get(idx) ?? 0) + 1)
          }
        }
      }
      if (!total || fg < total * 0.40) continue
      // 얼굴(눈) 영역은 어두운 속눈썹이 흰자·붉은 홍채를 덮지 않게 외곽 판정 임계치를 조금 높인다
      const inFaceBox = gy >= gh * 0.25 && gy <= gh * 0.65 && gx >= gw * 0.14 && gx <= gw * 0.55
      if (redCnt >= Math.max(1, fg * 0.18) && inFaceBox) {
        grid[gy][gx] = 18 // 눈 홍채·입 안
      } else if (whiteCnt >= Math.max(2, fg * 0.24) && inFaceBox) {
        grid[gy][gx] = 17 // 눈 흰자·송곳니
      } else if (darkCnt / fg >= (inFaceBox ? 0.48 : 0.36)) {
        grid[gy][gx] = 0
      } else if (goldCnt >= Math.max(2, fg * 0.26)) {
        const mr = sr / fg
        grid[gy][gx] = mr > 180 ? 20 : 19 // 금장 장식
      } else {
        let bestIdx = -1, bestN = 0
        for (const [idx, n] of counts) if (n > bestN) { bestN = n; bestIdx = idx }
        if (bestIdx < 0) bestIdx = nearestPalIdx(sr / fg, sg / fg, sb / fg, false)
        grid[gy][gx] = bestIdx
      }
    }
  }

  // 주 전경 외 12px 미만 고립 노이즈 제거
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
    if (comps[i].length < 12) for (const [cx, cy] of comps[i]) grid[cy][cx] = -1
  }

  // 외곽 테두리 1px 보강: 색 픽셀이 배경과 4방향으로 직접 닿되 외곽선(0)·깊은자두(1)가 아닌 경우에만 0으로 마감
  const borderFixes = []
  for (let y = 1; y < gh - 1; y++) {
    for (let x = 1; x < gw - 1; x++) {
      if (grid[y][x] >= 0) continue
      const touchesColor = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => grid[y + dy][x + dx] > 1)
      if (touchesColor) borderFixes.push([x, y])
    }
  }
  for (const [x, y] of borderFixes) grid[y][x] = 0

  let minX = gw, maxX = -1, minY = gh, maxY = -1
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    if (grid[y][x] >= 0) {
      if (x < minX) minX = x; if (x > maxX) maxX = x
      if (y < minY) minY = y; if (y > maxY) maxY = y
    }
  }
  // 1px 여유 패딩 유지
  minX = Math.max(0, minX - 1); maxX = Math.min(gw - 1, maxX + 1)
  minY = Math.max(0, minY - 1); maxY = Math.min(gh - 1, maxY + 1)
  const cw = maxX - minX + 1
  const ch = maxY - minY + 1
  const cropped = Array.from({ length: ch }, (_, y) =>
    Array.from({ length: cw }, (_, x) => grid[minY + y][minX + x]),
  )

  console.log(`[${tag}] cellSize=${cellSize.toFixed(2)} (phase=${offX.toFixed(1)},${offY.toFixed(1)}) -> ${cw}x${ch}`)
  postCleanup(cropped, tag)
  return { w: cw, h: ch, grid: cropped }
}

function postCleanup(grid, tag) {
  const h = grid.length, w = grid[0].length
  const isA = tag.includes('Attack-A')

  // 1) 날개 앞 관절의 작은 연한 뿔 돌기 제거 (기본 가고일 날개 형태와 일치)
  if (isA) {
    for (let y = 15; y <= 19; y++) {
      for (let x = 34; x <= 40; x++) {
        if (y < h && x < w && [10, 11, 12, 13, 14, 15, 16, 17].includes(grid[y][x])) grid[y][x] = -1
      }
    }
    // 끊어진 날개 앞 외곽 한 칸 정리
    if (17 < h && 39 < w && grid[17][39] === -1 && grid[17][40] > 0) grid[17][39] = 0
    if (18 < h && 38 < w && grid[18][38] === -1 && grid[18][39] >= 0) grid[18][38] = 0
    // 꼬리 위 1px 갈색 잡티(j=9) 제거
    if (21 < h && 59 < w && grid[21][59] === 9) grid[21][59] = 5
  } else {
    for (let y = 10; y <= 14; y++) {
      for (let x = 50; x <= 55; x++) {
        if (y < h && x < w) {
          if (grid[y][x] >= 10 || (x <= 53 && grid[y][x] === 0)) grid[y][x] = -1
        }
      }
    }
    if (12 < h && 55 < w && grid[12][55] > 0) grid[12][54] = 0
    if (13 < h && 55 < w && grid[13][55] > 0) grid[13][54] = 0
  }

  // 2) 뿔 색(k=10, l=11, m=12)은 뿔 영역에만, 피부 색(o=14, p=15, q=16)은 뿔 밖 피부에만 사용
  //    흰자(r=17)는 눈·입 영역에만 허용 (손·피부로 새지 않게)
  const inHorn = (x, y) => isA ? (y <= 33 && x <= 34) : (y <= 17 && x <= 49)
  const inFace = (x, y) => isA ? (x >= 10 && x <= 30 && y >= 37 && y <= 51) : (x >= 20 && x <= 40 && y >= 24 && y <= 36)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = grid[y][x]
      if (c < 0) continue
      if (inHorn(x, y)) {
        if (c === 14) grid[y][x] = 10
        else if (c === 15) grid[y][x] = 11
        else if (c === 16 || c === 17) grid[y][x] = 12
      } else {
        if (c === 10) grid[y][x] = 14
        else if (c === 11) grid[y][x] = 15
        else if (c === 12) grid[y][x] = 16
        else if (c === 17 && !inFace(x, y)) grid[y][x] = 16
      }
    }
  }

  // 3) 날개·머리카락 끄트머리 위에 잘못 붙은 연한 살구색/장미색 점 정리
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (![14, 15, 16].includes(grid[y][x])) continue
      // 손/몸/얼굴이 아닌 날개 상단(y < 28)에 1px 살구색 점이 있으면 날개/머리 톤(7)으로
      if (y < (isA ? 28 : 22) && !inHorn(x, y)) grid[y][x] = 7
    }
  }
}

function gridToRows(grid) {
  return grid.map((r) => r.map((idx) => (idx < 0 ? '.' : CHARS[idx])).join(''))
}

function rowsToGrid(rows) {
  return rows.map((r) => [...r].map((ch) => (ch === '.' ? -1 : CHARS.indexOf(ch))))
}

const rawImg = readPng(RAW_PNG)
const { bg, boxA, boxB } = removeBackgroundAndSplit(rawImg)
const poseA = quantizePose(rawImg, bg, boxA, CELL_A, 'Attack-A (Dive)')
const poseB = quantizePose(rawImg, bg, boxB, CELL_B, 'Attack-B (Slash)')

const writeSource = (fileName, exportName, comment, rows) => {
  const content = `${comment}
export const ${exportName}: string[] = [
${rows.map((r) => `  '${r}',`).join('\n')}
]
`
  fs.writeFileSync(path.join(ROOT, 'src', 'art', fileName), content, 'utf8')
  console.log(`Wrote src/art/${fileName} (${rows[0].length}x${rows.length})`)
}

writeSource(
  'gargoyle-attack-a-source.ts',
  'gargoyleAttackARows',
  `// 가고일 A안 공격(급강하 내려찍기) 키포즈 원화 (${poseA.w}x${poseA.h}, 왼쪽 방향, gargoylePalette 공용)`,
  gridToRows(poseA.grid),
)
writeSource(
  'gargoyle-attack-b-source.ts',
  'gargoyleAttackBRows',
  `// 가고일 B안 공격(공중 제자리 대스윙) 키포즈 원화 (${poseB.w}x${poseB.h}, 왼쪽 방향, gargoylePalette 공용)`,
  gridToRows(poseB.grid),
)

// 검수 시트 생성: 기준 비행 원화 | A안 급강하 | B안 제자리 대스윙 (4배 확대)
const baseGridFull = rowsToGrid(gargoyleRows)
// 기준 원화 활성 crop
let bx0 = 999, bx1 = -1, by0 = 999, by1 = -1
for (let y = 0; y < baseGridFull.length; y++) for (let x = 0; x < baseGridFull[y].length; x++) {
  if (baseGridFull[y][x] >= 0) {
    if (x < bx0) bx0 = x; if (x > bx1) bx1 = x
    if (y < by0) by0 = y; if (y > by1) by1 = y
  }
}
const baseCrop = baseGridFull.slice(by0, by1 + 1).map((r) => r.slice(bx0, bx1 + 1))

const s = 4
const gap = 20
const items = [baseCrop, poseA.grid, poseB.grid]
const maxH = Math.max(...items.map((g) => g.length))
const totalW = items.reduce((sum, g) => sum + g[0].length * s, 0) + gap * (items.length + 1)
const totalH = maxH * s + gap * 2 + 90
const cmp = Buffer.alloc(totalW * totalH * 4)
for (let y = 0; y < totalH; y++) for (let x = 0; x < totalW; x++) {
  const p = (y * totalW + x) * 4
  const chk = ((x >> 3) + (y >> 3)) & 1
  cmp[p] = chk ? 38 : 30; cmp[p + 1] = chk ? 30 : 23; cmp[p + 2] = chk ? 54 : 44; cmp[p + 3] = 255
}

const drawGrid = (grid, ox, oy, scale) => {
  for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[y].length; x++) {
    const idx = grid[y][x]
    if (idx < 0) continue
    const [r, g, b] = palRgb[idx]
    for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
      const px = ox + x * scale + sx, py = oy + y * scale + sy
      if (px < 0 || py < 0 || px >= totalW || py >= totalH) continue
      const p = (py * totalW + px) * 4
      cmp[p] = r; cmp[p + 1] = g; cmp[p + 2] = b; cmp[p + 3] = 255
    }
  }
}

let curX = gap
for (const g of items) {
  const oy = gap + (maxH - g.length) * s
  drawGrid(g, curX, oy, s)
  // 하단 1x 실제 크기 미리보기
  drawGrid(g, curX, gap * 2 + maxH * s, 1)
  curX += g[0].length * s + gap
}
writePng(path.join(OUT_DIR, 'keyposes-quantized-check.png'), totalW, totalH, cmp)
console.log('Wrote _preview/gargoyle-rig/keyposes-quantized-check.png')
