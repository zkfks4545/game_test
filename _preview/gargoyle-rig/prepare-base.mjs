// 기준 비행 원화(src/assets/gargoyle-flight.png, 90x86)를 21색 공용 팔레트로 양자화해
// src/art/gargoyle-source.ts 를 생성하고, 검수 이미지(base-quantize-check.png)와
// 키포즈 생성용 8배 레퍼런스(gargoyle-ref-8x.png)를 출력한다.
// 실행: node _preview/gargoyle-rig/prepare-base.mjs
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { writePng, hexRgb } from '../../scripts/pixel-io.mjs'

const ROOT = process.cwd()
const SRC_PNG = path.join(ROOT, 'src', 'assets', 'gargoyle-flight.png')
const OUT_DIR = path.join(ROOT, '_preview', 'gargoyle-rig')
const OUT_TS = path.join(ROOT, 'src', 'art', 'gargoyle-source.ts')
fs.mkdirSync(OUT_DIR, { recursive: true })

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

// 가고일 공용 21색 팔레트 (인덱스 0 = 외곽선)
export const PALETTE = [
  '#1b010d', // a: 외곽선
  '#301322', // b: 깊은 어두운 자두 (눈썹·머리카락 안쪽 선·의상 경계)
  '#3c1a30', // c: 어두운 보라 그림자 (머리·날개 접힘·의상)
  '#56263f', // d: 중간 어두운 보라 (의상·부츠 음영·머리)
  '#61314e', // e: 머리·기본 보라
  '#753b57', // f: 꼬리·부츠 밝은 보라
  '#7e3553', // g: 날개 뼈대·버건디 음영
  '#9d3f5e', // h: 날개 막·머리 하이라이트 진홍
  '#b34b6d', // i: 날개·머리 밝은 자주 하이라이트
  '#7e5956', // j: 뿔 어두운 그림자
  '#c8949f', // k: 뿔 장밋빛 중간 그림자
  '#e7c7bb', // l: 뿔 중간 밝은 크림
  '#fce2d1', // m: 뿔 밝은 크림 하이라이트
  '#c98878', // n: 피부 어두운 그림자
  '#eb9a86', // o: 피부 중간 그림자·볼 홍조
  '#f9c3ab', // p: 피부 기본 복숭아
  '#ffe1cc', // q: 피부 밝은 하이라이트
  '#fdfcfc', // r: 눈 흰자·이빨
  '#c44950', // s: 눈 붉은 홍채·입 안
  '#986a3d', // t: 금장 어두운 톤
  '#cfa050', // u: 금장 밝은 톤
]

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

const palRgb = PALETTE.map(hexRgb)

function nearestPaletteIndex(r, g, b) {
  // 가중 RGB + 채도/명도 균형 거리 (작은 포인트 색 보존)
  const lum = 0.299 * r + 0.587 * g + 0.114 * b
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < palRgb.length; i++) {
    const [pr, pg, pb] = palRgb[i]
    const plum = 0.299 * pr + 0.587 * pg + 0.114 * pb
    const dr = r - pr, dg = g - pg, db = b - pb
    const dlum = lum - plum
    let d = dr * dr * 0.30 + dg * dg * 0.45 + db * db * 0.25 + dlum * dlum * 0.45
    // 밝은 흰자와 뿔 크림 구분: 채도가 거의 없고 아주 밝으면 흰자(#fdfcfc) 우선
    if (i === 17 && (r < 225 || Math.max(r, g, b) - Math.min(r, g, b) > 22)) d += 1200
    // 붉은 눈/입술: 붉기가 뚜렷하지 않으면 날개/피부로 번지지 않게 페널티
    if (i === 18 && r - Math.max(g, b) < 55) d += 1400
    // 금장 색은 노란-주황 기운(r > g > b, r - b >= 45)이 있을 때만 허용
    if ((i === 19 || i === 20) && (r - b < 42 || g - b < 20)) d += 1200
    if (d < bestD) { bestD = d; best = i }
  }
  return best
}

const src = readPng(SRC_PNG)
const rows = []
const grid = new Int16Array(src.w * src.h).fill(-1)

for (let y = 0; y < src.h; y++) {
  let row = ''
  for (let x = 0; x < src.w; x++) {
    const i = (y * src.w + x) * 4
    if (src.px[i + 3] < 128) {
      row += '.'
      continue
    }
    const r = src.px[i], g = src.px[i + 1], b = src.px[i + 2]
    let idx = nearestPaletteIndex(r, g, b)
    // 외곽 경계 픽셀(투명 픽셀과 상하좌우 인접)이 아주 어두우면 확실히 외곽선(0)으로
    const touchesEmpty = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => {
      const nx = x + dx, ny = y + dy
      return nx < 0 || ny < 0 || nx >= src.w || ny >= src.h || src.px[(ny * src.w + nx) * 4 + 3] < 128
    })
    if (touchesEmpty && (0.299 * r + 0.587 * g + 0.114 * b) < 48) idx = 0
    grid[y * src.w + x] = idx
    row += CHARS[idx]
  }
  rows.push(row)
}

// TypeScript 소스 파일 출력
const tsSource = `// 가고일 기준 비행 원화 (src/assets/gargoyle-flight.png, ${src.w}x${src.h}, 왼쪽을 보는 방향)
// 21색 공용 팔레트 + 문자 격자. _preview/gargoyle-rig/prepare-base.mjs 로 생성.
export const gargoylePalette: string[] = [
${PALETTE.map((c, i) => `  '${c}', // ${CHARS[i]}`).join('\n')}
]

export const gargoyleRows: string[] = [
${rows.map((r) => `  '${r}',`).join('\n')}
]
`
fs.writeFileSync(OUT_TS, tsSource, 'utf8')
console.log(`Wrote ${OUT_TS} (${src.w}x${src.h}, ${PALETTE.length} colors)`)

// 검수 이미지: 원본(왼) vs 양자화(오른) 4배 확대 + 하단 얼굴 8배 비교
const scale = 4
const pad = 16
const cmpW = src.w * scale * 2 + pad * 3
const cmpH = src.h * scale + pad * 2 + 120
const cmp = Buffer.alloc(cmpW * cmpH * 4)
// 어두운 보라 체크 배경
for (let y = 0; y < cmpH; y++) {
  for (let x = 0; x < cmpW; x++) {
    const p = (y * cmpW + x) * 4
    const chk = ((x >> 3) + (y >> 3)) & 1
    cmp[p] = chk ? 38 : 30
    cmp[p + 1] = chk ? 30 : 23
    cmp[p + 2] = chk ? 54 : 44
    cmp[p + 3] = 255
  }
}

const putScaled = (ox, oy, s, x0, y0, w, h, getRgba) => {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const col = getRgba(x0 + x, y0 + y)
      if (!col) continue
      for (let sy = 0; sy < s; sy++) {
        for (let sx = 0; sx < s; sx++) {
          const p = ((oy + y * s + sy) * cmpW + (ox + x * s + sx)) * 4
          cmp[p] = col[0]; cmp[p + 1] = col[1]; cmp[p + 2] = col[2]; cmp[p + 3] = 255
        }
      }
    }
  }
}

const getOrig = (x, y) => {
  const i = (y * src.w + x) * 4
  return src.px[i + 3] >= 128 ? [src.px[i], src.px[i + 1], src.px[i + 2]] : null
}
const getQuant = (x, y) => {
  const idx = grid[y * src.w + x]
  return idx >= 0 ? palRgb[idx] : null
}

putScaled(pad, pad, scale, 0, 0, src.w, src.h, getOrig)
putScaled(pad * 2 + src.w * scale, pad, scale, 0, 0, src.w, src.h, getQuant)
// 하단 얼굴·몸통 중앙 확대 (x: 4..48, y: 40..68 -> 4x? wait 44*3=132 fits in 120px? use 4x of 28x28)
putScaled(pad, pad * 2 + src.h * scale, 4, 8, 42, 34, 26, getOrig)
putScaled(pad * 2 + src.w * scale, pad * 2 + src.h * scale, 4, 8, 42, 34, 26, getQuant)

writePng(path.join(OUT_DIR, 'base-quantize-check.png'), cmpW, cmpH, cmp)

// 8배 레퍼런스 (순백 배경, 활성 영역 주변 여백, 왼쪽 방향 그대로)
let minX = src.w, maxX = 0, minY = src.h, maxY = 0
for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
  if (grid[y * src.w + x] >= 0) {
    if (x < minX) minX = x; if (x > maxX) maxX = x
    if (y < minY) minY = y; if (y > maxY) maxY = y
  }
}
const fw = maxX - minX + 1, fh = maxY - minY + 1
const refScale = 8, refMargin = 32
const refW = fw * refScale + refMargin * 2
const refH = fh * refScale + refMargin * 2
const refBuf = Buffer.alloc(refW * refH * 4, 255)
for (let y = 0; y < fh; y++) {
  for (let x = 0; x < fw; x++) {
    const i = ((minY + y) * src.w + (minX + x)) * 4
    if (src.px[i + 3] < 128) continue
    const r = src.px[i], g = src.px[i + 1], b = src.px[i + 2]
    for (let sy = 0; sy < refScale; sy++) {
      for (let sx = 0; sx < refScale; sx++) {
        const p = ((refMargin + y * refScale + sy) * refW + (refMargin + x * refScale + sx)) * 4
        refBuf[p] = r; refBuf[p + 1] = g; refBuf[p + 2] = b; refBuf[p + 3] = 255
      }
    }
  }
}
writePng(path.join(OUT_DIR, 'gargoyle-ref-8x.png'), refW, refH, refBuf)
console.log(`Active bbox: x=${minX}..${maxX}, y=${minY}..${maxY} (${fw}x${fh}), ref=${refW}x${refH}`)
