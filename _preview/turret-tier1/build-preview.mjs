import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { writePng, hexRgb } from '../../scripts/pixel-io.mjs'
import { paintRegion } from '../../src/art/regions.ts'
import { humanWarriorRig } from '../../src/art/human-warrior-rig.ts'
import { world } from '../../src/game/data.ts'

// Mirrors src/art/bases.ts (avoid importing .png Vite asset modules directly in Node)
const BASE_DRAW_SCALE = 0.5
const BASE_GATE_INSET = 48

const outDir = path.resolve(import.meta.dirname)
const rootDir = path.resolve(outDir, '../..')

// ── Pure Node PNG Decoder (ColorType 2 RGB / 6 RGBA, Filter 0~4) ──
function readPng(filePath) {
  const buf = fs.readFileSync(filePath)
  let off = 8
  let w = 0
  let h = 0
  let bitDepth = 0
  let colorType = 0
  const idat = []
  while (off < buf.length) {
    const len = buf.readUInt32BE(off)
    const type = buf.toString('ascii', off + 4, off + 8)
    const data = buf.subarray(off + 8, off + 8 + len)
    if (type === 'IHDR') {
      w = data.readUInt32BE(0)
      h = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
    } else if (type === 'IDAT') {
      idat.push(data)
    } else if (type === 'IEND') {
      break
    }
    off += 12 + len
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType} (${filePath})`)
  }
  const bpp = colorType === 6 ? 4 : 3
  const stride = w * bpp
  const raw = zlib.inflateSync(Buffer.concat(idat))
  const px = Buffer.alloc(h * stride)
  const paeth = (a, b, c) => {
    const p = a + b - c
    const pa = Math.abs(p - a)
    const pb = Math.abs(p - b)
    const pc = Math.abs(p - c)
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c
  }
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)]
    const rowIn = y * (stride + 1) + 1
    const rowOut = y * stride
    for (let i = 0; i < stride; i++) {
      let v = raw[rowIn + i]
      const a = i >= bpp ? px[rowOut + i - bpp] : 0
      const b = y > 0 ? px[rowOut - stride + i] : 0
      const c = y > 0 && i >= bpp ? px[rowOut - stride + i - bpp] : 0
      if (filter === 1) v = (v + a) & 255
      else if (filter === 2) v = (v + b) & 255
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255
      else if (filter === 4) v = (v + paeth(a, b, c)) & 255
      px[rowOut + i] = v
    }
  }
  const rgba = Buffer.alloc(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = px[i * bpp]
    rgba[i * 4 + 1] = px[i * bpp + 1]
    rgba[i * 4 + 2] = px[i * bpp + 2]
    rgba[i * 4 + 3] = bpp === 4 ? px[i * bpp + 3] : 255
  }
  return { w, h, rgba }
}

// ── Castle-Harmonized Palette (from plan + base-human.png tones) ──
const PALETTE_HEX = [
  '#1d0f24', '#361f3d', // outline / deep plum shadow
  '#573c5e', '#7c5c7c', '#a88299', '#cfaaa8', '#f2d0ba', '#ffe9cd', // stone (castle match)
  '#472428', '#6e3932', '#98583f', '#c27e53', '#e2a874', // oak wood
  '#35334a', '#52546e', '#767c98', '#9ea7c2', '#ccd4e6', // steel / iron
  '#5e182a', '#99263a', '#c93b4b', '#e86366', // royal crimson
  '#7d4a22', '#b87628', '#e8ab3c', '#ffe078', // royal gold
  '#fff4e4', '#ffffff', // bowstring / bright highlights
]
const PALETTE_RGB = PALETTE_HEX.map(hexRgb)
const OUTLINE_INDICES = new Set([0, 1]) // #1d0f24, #361f3d

function nearestPaletteIndex(r, g, b) {
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const [pr, pg, pb] = PALETTE_RGB[i]
    const dr = r - pr
    const dg = g - pg
    const db = b - pb
    // Slight perceptual weighting leaning green/red and keeping outline darks faithful
    const d = dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  return best
}

function lumaAndSat(r, g, b) {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const luma = 0.299 * r + 0.587 * g + 0.114 * b
  return { luma, sat: max - min }
}

// ── Background Flood-Fill & Fringe Removal ──
function removeWhiteBackground(img) {
  const { w, h, rgba } = img
  const bg = new Uint8Array(w * h)
  const q = new Int32Array(w * h)
  let qh = 0
  let qt = 0

  const isBg = (idx) => {
    const p = idx * 4
    const r = rgba[p]
    const g = rgba[p + 1]
    const b = rgba[p + 2]
    const a = rgba[p + 3]
    if (a < 128) return true
    if (r > 232 && g > 232 && b > 232) return true
    const { luma, sat } = lumaAndSat(r, g, b)
    return luma > 238 && sat < 20
  }

  const push = (x, y) => {
    const idx = y * w + x
    if (bg[idx] || !isBg(idx)) return
    bg[idx] = 1
    q[qt++] = idx
  }

  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1) }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y) }

  while (qh < qt) {
    const idx = q[qh++]
    const x = idx % w
    const y = (idx - x) / w
    if (x > 0) push(x - 1, y)
    if (x + 1 < w) push(x + 1, y)
    if (y > 0) push(x, y - 1)
    if (y + 1 < h) push(x, y + 1)
  }

  const out = Buffer.from(rgba)
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) out[i * 4 + 3] = 0
  }

  // Two-pass fringe cleanup for anti-aliased light neutral pixels touching transparency
  for (let pass = 0; pass < 2; pass++) {
    const toClear = []
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x
        const p = idx * 4
        if (out[p + 3] === 0) continue
        const touchesEmpty =
          (x > 0 && out[(idx - 1) * 4 + 3] === 0) ||
          (x + 1 < w && out[(idx + 1) * 4 + 3] === 0) ||
          (y > 0 && out[(idx - w) * 4 + 3] === 0) ||
          (y + 1 < h && out[(idx + w) * 4 + 3] === 0)
        if (!touchesEmpty) continue
        const { luma, sat } = lumaAndSat(out[p], out[p + 1], out[p + 2])
        if (luma > 205 && sat < 24) toClear.push(idx)
      }
    }
    for (const idx of toClear) out[idx * 4 + 3] = 0
  }

  return { w, h, rgba: out }
}

// ── Split 3 turrets along X-axis opacity profile ──
function splitHorizontalComponents(img, expectedCount = 3) {
  const { w, h, rgba } = img
  const colCount = new Int32Array(w)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 0) colCount[x]++
    }
  }
  const spans = []
  let inSpan = false
  let sx = 0
  for (let x = 0; x < w; x++) {
    if (!inSpan && colCount[x] > 0) { inSpan = true; sx = x }
    else if (inSpan && colCount[x] === 0) { spans.push([sx, x - 1]); inSpan = false }
  }
  if (inSpan) spans.push([sx, w - 1])

  const boxes = spans.map(([x0, x1]) => {
    let minY = h
    let maxY = -1
    let area = 0
    for (let y = 0; y < h; y++) {
      for (let x = x0; x <= x1; x++) {
        if (rgba[(y * w + x) * 4 + 3] > 0) {
          area++
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    return { x0, x1, y0: minY, y1: maxY, w: x1 - x0 + 1, h: maxY - minY + 1, area }
  })

  const picked = boxes
    .sort((a, b) => b.area - a.area)
    .slice(0, expectedCount)
    .sort((a, b) => a.x0 - b.x0)

  if (picked.length !== expectedCount) {
    throw new Error(`Expected ${expectedCount} turrets, found ${picked.length}`)
  }
  return picked
}

// ── Clean internal white enclosed pockets (e.g., inside bowstring loops) ──
function clearEnclosedBrightWhite(rgba, w, h) {
  // Inside bowstring triangles/gaps, the white background is cut off from image borders.
  // Clear contiguous near-pure-white pockets touching dark outline or large flat #f5+ neutral areas.
  const visited = new Uint8Array(w * h)
  const isPureWhiteBg = (p) => {
    if (rgba[p + 3] === 0) return false
    const r = rgba[p]
    const g = rgba[p + 1]
    const b = rgba[p + 2]
    const { luma, sat } = lumaAndSat(r, g, b)
    return (r > 236 && g > 236 && b > 236) || (luma > 242 && sat < 14)
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x
      if (visited[start] || !isPureWhiteBg(start * 4)) continue
      const comp = []
      const q = [start]
      visited[start] = 1
      let qi = 0
      while (qi < q.length) {
        const idx = q[qi++]
        comp.push(idx)
        const cx = idx % w
        const cy = (idx - cx) / w
        const ns = []
        if (cx > 0) ns.push(idx - 1)
        if (cx + 1 < w) ns.push(idx + 1)
        if (cy > 0) ns.push(idx - w)
        if (cy + 1 < h) ns.push(idx + w)
        for (const n of ns) {
          if (!visited[n] && isPureWhiteBg(n * 4)) {
            visited[n] = 1
            q.push(n)
          }
        }
      }
      // Clear pockets that are unmistakably background holes (area >= 45 px in 1344x756 concept)
      if (comp.length >= 45) {
        for (const idx of comp) rgba[idx * 4 + 3] = 0
        // Also strip 1px anti-aliased bright neutral halo bordering the hole
        const halo = []
        for (const idx of comp) {
          const cx = idx % w
          const cy = (idx - cx) / w
          for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]) {
            if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
            const ni = ny * w + nx
            const np = ni * 4
            if (rgba[np + 3] === 0) continue
            const { luma, sat } = lumaAndSat(rgba[np], rgba[np + 1], rgba[np + 2])
            if (luma > 205 && sat < 24) halo.push(ni)
          }
        }
        for (const ni of halo) rgba[ni * 4 + 3] = 0
      }
    }
  }
}

// ── Mode-Based Palette-Quantized Downsampler ──
function downsampleTurret(src, box, targetW = 64, flipX = false) {
  const targetH = Math.round(box.h * (targetW / box.w))
  const grid = new Int16Array(targetW * targetH).fill(-1)

  for (let ty = 0; ty < targetH; ty++) {
    const sy0 = box.y0 + (ty * box.h) / targetH
    const sy1 = box.y0 + ((ty + 1) * box.h) / targetH
    const iy0 = Math.floor(sy0)
    const iy1 = Math.min(box.y1 + 1, Math.ceil(sy1))

    for (let tx = 0; tx < targetW; tx++) {
      const srcTx = flipX ? targetW - 1 - tx : tx
      const sx0 = box.x0 + (srcTx * box.w) / targetW
      const sx1 = box.x0 + ((srcTx + 1) * box.w) / targetW
      const ix0 = Math.floor(sx0)
      const ix1 = Math.min(box.x1 + 1, Math.ceil(sx1))

      let total = 0
      let opaque = 0
      let outlineCount = 0
      const counts = new Int32Array(PALETTE_HEX.length)

      for (let sy = iy0; sy < iy1; sy++) {
        for (let sx = ix0; sx < ix1; sx++) {
          if (sx < box.x0 || sx > box.x1 || sy < box.y0 || sy > box.y1) continue
          total++
          const p = (sy * src.w + sx) * 4
          if (src.rgba[p + 3] < 128) continue
          opaque++
          const pi = nearestPaletteIndex(src.rgba[p], src.rgba[p + 1], src.rgba[p + 2])
          counts[pi]++
          if (OUTLINE_INDICES.has(pi)) outlineCount++
        }
      }

      if (total === 0 || opaque / total < 0.36) continue

      // Prioritize dark outline if >= 30% of opaque pixels in cell are outline tones
      if (outlineCount / opaque >= 0.30) {
        grid[ty * targetW + tx] = counts[0] >= counts[1] ? 0 : 1
        continue
      }

      let best = 0
      let bestC = -1
      for (let i = 0; i < counts.length; i++) {
        if (counts[i] > bestC) { bestC = counts[i]; best = i }
      }
      grid[ty * targetW + tx] = best
    }
  }

  // Remove isolated specks (0 orthogonal neighbors; or 1 neighbor if tiny bright dot outside)
  const cleaned = Int16Array.from(grid)
  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const i = y * targetW + x
      if (grid[i] < 0) continue
      let n = 0
      if (x > 0 && grid[i - 1] >= 0) n++
      if (x + 1 < targetW && grid[i + 1] >= 0) n++
      if (y > 0 && grid[i - targetW] >= 0) n++
      if (y + 1 < targetH && grid[i + targetW] >= 0) n++
      if (n === 0) cleaned[i] = -1
    }
  }

  // Polish outer rim pixels that quantized to bright near-white (#ffffff / #fff4e4) so edges stay crisp
  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      const i = y * targetW + x
      const v = cleaned[i]
      if (v < 0) continue
      const isEdge =
        x === 0 || x === targetW - 1 || y === 0 || y === targetH - 1 ||
        cleaned[i - 1] < 0 || cleaned[i + 1] < 0 || cleaned[i - targetW] < 0 || cleaned[i + targetW] < 0
      if (isEdge && (v === 26 || v === 27)) {
        // Keep a dark plum crisp border rather than pale fringe
        cleaned[i] = 0
      }
    }
  }

  // Trim empty outer margins while leaving 1px clean padding
  let minX = targetW, maxX = -1, minY = targetH, maxY = -1
  for (let y = 0; y < targetH; y++) {
    for (let x = 0; x < targetW; x++) {
      if (cleaned[y * targetW + x] >= 0) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const outW = (maxX - minX + 1) + 2
  const outH = (maxY - minY + 1) + 2
  const rgba = Buffer.alloc(outW * outH * 4)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const v = cleaned[y * targetW + x]
      if (v < 0) continue
      const [r, g, b] = PALETTE_RGB[v]
      const p = ((y - minY + 1) * outW + (x - minX + 1)) * 4
      rgba[p] = r; rgba[p + 1] = g; rgba[p + 2] = b; rgba[p + 3] = 255
    }
  }
  return { w: outW, h: outH, rgba }
}

// ── Pixel Bolt Projectile (28x9, left-facing, crisp heavy iron tip & crimson fletching) ──
function makeBoltSprite() {
  const rows = [
    '......o...............oo..oo',
    '....oosO.............oRrRRro',
    '..ossWSSOOoooooooooooRrrrRro',
    '.osswSWWwwMMMMMMMMMMMMrrrRro',
    'osssWWWWWwwwwmmmmmmmmmmrrroo',
    '.osssSSSWODDDDDDDDDDDoRrrRro',
    '..osssSSOOoooooooooooRrrrRro',
    '....ooSSo............oRrRRro',
    '......o...............oo..oo',
  ]
  const map = {
    '.': null,
    o: '#1d0f24',
    s: '#767c98',
    S: '#9ea7c2',
    O: '#52546e',
    w: '#ccd4e6',
    W: '#fff4e4',
    m: '#98583f',
    M: '#c27e53',
    d: '#6e3932',
    D: '#472428',
    r: '#99263a',
    R: '#c93b4b',
  }
  const w = rows[0].length
  const h = rows.length
  const rgba = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hex = map[rows[y][x]]
      if (!hex) continue
      const [r, g, b] = hexRgb(hex)
      const p = (y * w + x) * 4
      rgba[p] = r; rgba[p + 1] = g; rgba[p + 2] = b; rgba[p + 3] = 255
    }
  }
  return { w, h, rgba }
}

// ── Tiny Canvas Blit Helpers ──
function createSurface(w, h, bgHex = null) {
  const rgba = Buffer.alloc(w * h * 4)
  if (bgHex) {
    const [r, g, b] = hexRgb(bgHex)
    for (let i = 0; i < w * h; i++) {
      rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = 255
    }
  }
  return { w, h, rgba }
}

function fillRect(dst, x, y, w, h, hex, alpha = 255) {
  const [r, g, b] = hexRgb(hex)
  const x0 = Math.max(0, Math.round(x))
  const y0 = Math.max(0, Math.round(y))
  const x1 = Math.min(dst.w, Math.round(x + w))
  const y1 = Math.min(dst.h, Math.round(y + h))
  const sa = alpha / 255
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const p = (py * dst.w + px) * 4
      if (sa >= 1) {
        dst.rgba[p] = r; dst.rgba[p + 1] = g; dst.rgba[p + 2] = b; dst.rgba[p + 3] = 255
      } else {
        dst.rgba[p] = Math.round(dst.rgba[p] * (1 - sa) + r * sa)
        dst.rgba[p + 1] = Math.round(dst.rgba[p + 1] * (1 - sa) + g * sa)
        dst.rgba[p + 2] = Math.round(dst.rgba[p + 2] * (1 - sa) + b * sa)
        dst.rgba[p + 3] = 255
      }
    }
  }
}

function blit(dst, src, dx, dy, scale = 1, flipX = false) {
  const rx = Math.round(dx)
  const ry = Math.round(dy)
  for (let sy = 0; sy < src.h; sy++) {
    for (let sx = 0; sx < src.w; sx++) {
      const sp = (sy * src.w + (flipX ? src.w - 1 - sx : sx)) * 4
      const sa = src.rgba[sp + 3]
      if (sa === 0) continue
      const r = src.rgba[sp], g = src.rgba[sp + 1], b = src.rgba[sp + 2]
      for (let oy = 0; oy < scale; oy++) {
        const py = ry + sy * scale + oy
        if (py < 0 || py >= dst.h) continue
        for (let ox = 0; ox < scale; ox++) {
          const px = rx + sx * scale + ox
          if (px < 0 || px >= dst.w) continue
          const dp = (py * dst.w + px) * 4
          if (sa >= 250) {
            dst.rgba[dp] = r; dst.rgba[dp + 1] = g; dst.rgba[dp + 2] = b; dst.rgba[dp + 3] = 255
          } else {
            const a = sa / 255
            dst.rgba[dp] = Math.round(dst.rgba[dp] * (1 - a) + r * a)
            dst.rgba[dp + 1] = Math.round(dst.rgba[dp + 1] * (1 - a) + g * a)
            dst.rgba[dp + 2] = Math.round(dst.rgba[dp + 2] * (1 - a) + b * a)
            dst.rgba[dp + 3] = 255
          }
        }
      }
    }
  }
}

// Nearest-neighbor arbitrary scale blit (for swordsman 1.25x @ 2x canvas = 2.5x)
function blitNN(dst, src, dx, dy, scaleX, scaleY = scaleX, flipX = false) {
  const dw = Math.round(src.w * scaleX)
  const dh = Math.round(src.h * scaleY)
  const rx = Math.round(dx)
  const ry = Math.round(dy)
  for (let py = 0; py < dh; py++) {
    const sy = Math.min(src.h - 1, Math.floor(py / scaleY))
    const ty = ry + py
    if (ty < 0 || ty >= dst.h) continue
    for (let px = 0; px < dw; px++) {
      const rawSx = Math.min(src.w - 1, Math.floor(px / scaleX))
      const sx = flipX ? src.w - 1 - rawSx : rawSx
      const sp = (sy * src.w + sx) * 4
      if (src.rgba[sp + 3] < 128) continue
      const tx = rx + px
      if (tx < 0 || tx >= dst.w) continue
      const dp = (ty * dst.w + tx) * 4
      dst.rgba[dp] = src.rgba[sp]
      dst.rgba[dp + 1] = src.rgba[sp + 1]
      dst.rgba[dp + 2] = src.rgba[sp + 2]
      dst.rgba[dp + 3] = 255
    }
  }
}

// 5x7 crisp bitmap glyphs for minimal sheet labels
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10001', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10001', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '10000', '11110', '00001', '00001', '11110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
}

function drawText(dst, text, x, y, hex, scale = 2) {
  let cx = x
  for (const ch of text.toUpperCase()) {
    const g = FONT_5X7[ch] ?? FONT_5X7[' ']
    for (let ry = 0; ry < 7; ry++) {
      for (let rx = 0; rx < 5; rx++) {
        if (g[ry][rx] === '1') fillRect(dst, cx + rx * scale, y + ry * scale, scale, scale, hex)
      }
    }
    cx += 6 * scale
  }
}

// ── Render outpost background (from src/art/regions.ts) to PNG buffer ──
function renderOutpostBg() {
  const pix = paintRegion('outpost')
  const { w, h } = pix
  const rgba = Buffer.alloc(w * h * 4)
  for (let i = 0; i < w * h; i++) {
    const hex = pix.data[i]
    if (!hex) continue
    const [r, g, b] = hexRgb(hex)
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = 255
  }
  return { w, h, rgba }
}

// ── Render swordsman idle F0 (from src/art/human-warrior-rig.ts) to PNG buffer ──
function renderSwordsmanIdle() {
  const fw = humanWarriorRig.frameW
  const fh = humanWarriorRig.frameH
  const pose = humanWarriorRig.animation('idle').poses[0]
  const frame = humanWarriorRig.render(pose)
  const rgba = Buffer.alloc(fw * fh * 4)
  for (let i = 0; i < fw * fh; i++) {
    const hex = frame[i]
    if (!hex) continue
    const [r, g, b] = hexRgb(hex)
    rgba[i * 4] = r; rgba[i * 4 + 1] = g; rgba[i * 4 + 2] = b; rgba[i * 4 + 3] = 255
  }
  return { w: fw, h: fh, rgba }
}

// ── Main Build ──
const concept = readPng(path.join(outDir, 'concept-raw.png'))
console.log(`Loaded concept-raw.png: ${concept.w}x${concept.h}`)

const masked = removeWhiteBackground(concept)
clearEnclosedBrightWhite(masked.rgba, masked.w, masked.h)
const boxes = splitHorizontalComponents(masked, 3)
console.log('Detected boxes:', boxes)

const configs = [
  { id: 'a', key: 'turret-a.png', title: 'A: OUTPOST WOODEN BALLISTA', label: 'A', targetW: 96, flipX: false, muzzleFrac: [0.06, 0.39], boltOffsetY: 0 },
  { id: 'b', key: 'turret-b.png', title: 'B: ARMORED IRON BALLISTA', label: 'B', targetW: 96, flipX: false, muzzleFrac: [0.06, 0.39], boltOffsetY: 0 },
  { id: 'c', key: 'turret-c.png', title: 'C: ROYAL TWIN BALLISTA', label: 'C', targetW: 96, flipX: false, muzzleFrac: [0.06, 0.34], boltOffsetY: 0 },
]

const turrets = {}
for (let i = 0; i < 3; i++) {
  const cfg = configs[i]
  const spr = downsampleTurret(masked, boxes[i], cfg.targetW, cfg.flipX)
  writePng(path.join(outDir, cfg.key), spr.w, spr.h, spr.rgba)
  turrets[cfg.id] = spr
  console.log(`Saved ${cfg.key}: ${spr.w}x${spr.h} (from ${boxes[i].w}x${boxes[i].h})`)
}

const bolt = makeBoltSprite()
writePng(path.join(outDir, 'bolt.png'), bolt.w, bolt.h, bolt.rgba)
console.log(`Saved bolt.png: ${bolt.w}x${bolt.h}`)

const outpostBg = renderOutpostBg()
writePng(path.join(outDir, 'outpost-bg.png'), outpostBg.w, outpostBg.h, outpostBg.rgba)

const swordsman = renderSwordsmanIdle()
writePng(path.join(outDir, 'swordsman-idle.png'), swordsman.w, swordsman.h, swordsman.rgba)
console.log(`Saved outpost-bg.png (${outpostBg.w}x${outpostBg.h}) & swordsman-idle.png (${swordsman.w}x${swordsman.h})`)

// ── Variant Comparison Sheet (turret-tier1-variants.png) ──
const sheetW = 1112
const sheetH = 576
const sheet = createSurface(sheetW, sheetH, '#1a1426')
drawText(sheet, 'TIER 1 TURRET VARIANTS - 3X AND 1X NATIVE (1.5X ENLARGED)', 28, 22, '#ffe078', 2)
drawText(sheet, 'MATCHING BASE-HUMAN.PNG PALETTE AND LEFT-FACING ANGLE', 28, 44, '#cfaaa8', 1)

const cardW = 340
const cardGap = 18
const cardH = 442
for (let i = 0; i < 3; i++) {
  const cfg = configs[i]
  const spr = turrets[cfg.id]
  const cx = 28 + i * (cardW + cardGap)
  const cy = 66
  fillRect(sheet, cx, cy, cardW, cardH, '#271e38')
  fillRect(sheet, cx, cy, cardW, 2, '#573c5e')
  fillRect(sheet, cx, cy + cardH - 2, cardW, 2, '#573c5e')
  drawText(sheet, cfg.title, cx + 14, cy + 12, '#ffe9cd', 1)

  // Checkerboard subtle backdrop strictly inside dedicated 3x preview area
  const zw = spr.w * 3
  const zh = spr.h * 3
  const bx = cx + Math.round((cardW - zw) / 2)
  const by = cy + 30 + Math.round((288 - zh) / 2)
  for (let gy = 0; gy < Math.ceil(zh / 16); gy++) {
    for (let gx = 0; gx < Math.ceil(zw / 16); gx++) {
      if ((gx + gy) % 2 === 0) fillRect(sheet, bx + gx * 16, by + gy * 16, Math.min(16, zw - gx * 16), Math.min(16, zh - gy * 16), '#302544')
    }
  }
  blit(sheet, spr, bx, by, 3)

  // Divider above 1x native & sky swatch strip
  fillRect(sheet, cx + 12, cy + 324, cardW - 24, 1, '#433256')
  drawText(sheet, `SIZE ${spr.w}X${spr.h}`, cx + 14, cy + 333, '#a88299', 1)
  blit(sheet, spr, cx + 14, cy + 434 - spr.h, 1)
  drawText(sheet, '1X DARK', cx + 118, cy + 418, '#7c5c7c', 1)
  // Sunset sky contrast swatch for right-side check (verifies zero white halo)
  fillRect(sheet, cx + 190, cy + 332, 136, 102, '#e09d6e')
  blit(sheet, spr, cx + 258 - Math.floor(spr.w / 2), cy + 430 - spr.h, 1)
}

// Bolt strip at bottom
fillRect(sheet, 28, 520, sheetW - 56, 42, '#271e38')
drawText(sheet, `BOLT ${bolt.w}X${bolt.h}:`, 42, 537, '#ffe078', 1)
blit(sheet, bolt, 136, 527, 3)
blit(sheet, bolt, 250, 536, 1)
fillRect(sheet, 298, 526, 64, 30, '#e09d6e')
blit(sheet, bolt, 316, 536, 1)
writePng(path.join(outDir, 'turret-tier1-variants.png'), sheetW, sheetH, sheet.rgba)
console.log('Saved turret-tier1-variants.png')

// ── In-Battle Composite (turret-tier1-in-battle.png) ──
// Exact base-human placement in 2x canvas space (1 pixel of base-human.png = 1 px on this surface)
const castle = readPng(path.join(rootDir, 'src/assets/base-human.png'))
const castleWorldX = world.baseX.human - BASE_GATE_INSET // 530
const castleWorldY = (world.groundY + 4) - Math.round(13 * 0.3) // 262
const castleX2 = castleWorldX * 2 // 1060
const castleBottomY2 = castleWorldY * 2 // 524
const castleTopY2 = castleBottomY2 - castle.h // 98

// Mount anchors in base-human.png native pixel coords (bottom-center of turret base)
// Lower parapet: left tower top ledge (right above gate left banner / flat merlons)
// Upper left tower parapet: flat crenellation top at x≈43, y≈166
const anchors = {
  lower: { x: 32, y: 278, label: 'LOWER PARAPET (GATE LEFT)' },
  upper: { x: 54, y: 170, label: 'UPPER LEFT TOWER' },
}
// Per-variant subtle seat adjustments so wooden legs / stone bases lock flush into castle stone
const seatOffsets = {
  a: { lower: { dx: -1, dy: 4 }, upper: { dx: -2, dy: 0 } },
  b: { lower: { dx: -4, dy: 6 }, upper: { dx: -2, dy: 2 } },
  c: { lower: { dx: -2, dy: 15 }, upper: { dx: -2, dy: 8 } },
}

// Each panel crops the right side of the 1280x720 2x battle view: world x=340..640 -> 600px wide, y=40..295 -> 510px tall
const cropX2 = 680
const cropY2 = 76
const panelW = 600
const panelH = 490

// Swordsman scale reference in front of gate (PR #45 scale 1.25 @ 2x canvas = 2.5x)
const swordScale = (humanWarriorRig.def.scale ?? 1) * 2
const swordFeetWorldX = 486
const swordFeetWorldY = world.groundY

const inBattleW = panelW * 3 + 16
const inBattleH = panelH + 40
const battleSheet = createSurface(inBattleW, inBattleH, '#161020')
drawText(battleSheet, 'STAGE 5 OUTPOST - 2X NATIVE BATTLE DENSITY WITH SWORDSMAN (1.25X) REF', 16, 12, '#ffe078', 2)

for (let i = 0; i < 3; i++) {
  const cfg = configs[i]
  const spr = turrets[cfg.id]
  const panel = createSurface(panelW, panelH, '#222835')

  // Draw outpost background (scaled 2x)
  blitNN(panel, outpostBg, -cropX2, -cropY2, 2, 2)

  // Draw subtle 150px range line marker on ground
  const rangeStartWorldX = world.baseX.human - 150 // 428
  const rangeX = rangeStartWorldX * 2 - cropX2
  fillRect(panel, rangeX, world.groundY * 2 - cropY2 - 18, 2, 26, '#ffe078', 180)

  // Draw castle base-human.png (1:1 at 2x canvas)
  blit(panel, castle, castleX2 - cropX2, castleTopY2 - cropY2, 1)

  // Draw turret mounted on lower-left parapet slot
  const off = seatOffsets[cfg.id].lower
  const tx = castleX2 + anchors.lower.x + off.dx - Math.round(spr.w / 2) - cropX2
  const ty = castleTopY2 + anchors.lower.y + off.dy - spr.h - cropY2
  blit(panel, spr, tx, ty, 1)

  // Draw bolt flying just left of muzzle for silhouette readability
  const mx = tx + Math.round(spr.w * cfg.muzzleFrac[0]) - 46
  const my = ty + Math.round(spr.h * cfg.muzzleFrac[1]) - Math.round(bolt.h / 2)
  blit(panel, bolt, mx, my, 1)

  // Draw swordsman idle ref in front of gate
  const swX = swordFeetWorldX * 2 - Math.round((swordsman.w * swordScale) / 2) - cropX2
  const swY = swordFeetWorldY * 2 - Math.round(swordsman.h * swordScale) - cropY2
  blitNN(panel, swordsman, swX, swY, swordScale, swordScale, false)

  // Header badge inside panel
  fillRect(panel, 0, 0, panelW, 28, '#1a1426', 210)
  drawText(panel, cfg.title, 12, 10, '#ffe9cd', 1)
  drawText(panel, '150PX RANGE', Math.max(12, rangeX + 6), world.groundY * 2 - cropY2 - 58, '#ffe078', 1)

  blit(battleSheet, panel, i * (panelW + 8), 36, 1)
}

writePng(path.join(outDir, 'turret-tier1-in-battle.png'), inBattleW, inBattleH, battleSheet.rgba)
console.log('Saved turret-tier1-in-battle.png')

// ── Tier 2 & 3 Extension: Flame Catapult & Royal Sanctum Spire ──
const PALETTE_TIER23_HEX = [
  ...PALETTE_HEX,
  '#a82818', '#e85624', '#ff9430', '#fff08a', // flame 4 tones
  '#9be8ff', '#fff9d6', // holy light 2 tones
]
const PALETTE_TIER23_RGB = PALETTE_TIER23_HEX.map(hexRgb)

function nearestIdxIn(palRgb, r, g, b) {
  let best = 0
  let bestDist = Infinity
  for (let i = 0; i < palRgb.length; i++) {
    const [pr, pg, pb] = palRgb[i]
    const dr = r - pr
    const dg = g - pg
    const db = b - pb
    const d = dr * dr * 0.30 + dg * dg * 0.59 + db * db * 0.11
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  return best
}

function removeWhiteBackgroundTier23(img) {
  const { w, h, rgba } = img
  const bg = new Uint8Array(w * h)
  const q = new Int32Array(w * h)
  let qh = 0
  let qt = 0

  const isPureNeutralBg = (idx) => {
    const p = idx * 4
    const r = rgba[p]
    const g = rgba[p + 1]
    const b = rgba[p + 2]
    const a = rgba[p + 3]
    if (a < 128) return true
    const { luma, sat } = lumaAndSat(r, g, b)
    if (r > 236 && g > 236 && b > 236 && sat < 14) return true
    return luma > 244 && sat < 10
  }

  const push = (x, y) => {
    const idx = y * w + x
    if (bg[idx] || !isPureNeutralBg(idx)) return
    bg[idx] = 1
    q[qt++] = idx
  }

  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1) }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y) }

  while (qh < qt) {
    const idx = q[qh++]
    const x = idx % w
    const y = (idx - x) / w
    if (x > 0) push(x - 1, y)
    if (x + 1 < w) push(x + 1, y)
    if (y > 0) push(x, y - 1)
    if (y + 1 < h) push(x, y + 1)
  }

  const out = Buffer.from(rgba)
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) out[i * 4 + 3] = 0
  }

  // Strip 1-pass pure neutral bright fringe touching transparency (preserve pale cyan/gold glow)
  const toClear = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x
      const p = idx * 4
      if (out[p + 3] === 0) continue
      const touchesEmpty =
        (x > 0 && out[(idx - 1) * 4 + 3] === 0) ||
        (x + 1 < w && out[(idx + 1) * 4 + 3] === 0) ||
        (y > 0 && out[(idx - w) * 4 + 3] === 0) ||
        (y + 1 < h && out[(idx + w) * 4 + 3] === 0)
      if (!touchesEmpty) continue
      const { luma, sat } = lumaAndSat(out[p], out[p + 1], out[p + 2])
      if (luma > 224 && sat < 12) toClear.push(idx)
    }
  }
  for (const idx of toClear) out[idx * 4 + 3] = 0

  // Clear strictly neutral pure-white enclosed holes (ropes/trusses) without touching flame/crystal cores
  const visited = new Uint8Array(w * h)
  const isHoleWhite = (p) => {
    if (out[p + 3] === 0) return false
    const { sat } = lumaAndSat(out[p], out[p + 1], out[p + 2])
    return out[p] > 238 && out[p + 1] > 238 && out[p + 2] > 238 && sat < 10
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const start = y * w + x
      if (visited[start] || !isHoleWhite(start * 4)) continue
      const comp = []
      const bfs = [start]
      visited[start] = 1
      let qi = 0
      while (qi < bfs.length) {
        const idx = bfs[qi++]
        comp.push(idx)
        const cx = idx % w
        const cy = (idx - cx) / w
        if (cx > 0 && !visited[idx - 1] && isHoleWhite((idx - 1) * 4)) { visited[idx - 1] = 1; bfs.push(idx - 1) }
        if (cx + 1 < w && !visited[idx + 1] && isHoleWhite((idx + 1) * 4)) { visited[idx + 1] = 1; bfs.push(idx + 1) }
        if (cy > 0 && !visited[idx - w] && isHoleWhite((idx - w) * 4)) { visited[idx - w] = 1; bfs.push(idx - w) }
        if (cy + 1 < h && !visited[idx + w] && isHoleWhite((idx + w) * 4)) { visited[idx + w] = 1; bfs.push(idx + w) }
      }
      if (comp.length >= 55) {
        for (const idx of comp) out[idx * 4 + 3] = 0
      }
    }
  }

  return { w, h, rgba: out }
}

function downsampleTurretTier23(src, box, opts) {
  const { targetW, targetH: fixedH, flipX = false, palHex = PALETTE_TIER23_HEX, palRgb = PALETTE_TIER23_RGB } = opts
  const wOut = targetW ?? Math.round(box.w * (fixedH / box.h))
  const hOut = fixedH ?? Math.round(box.h * (targetW / box.w))
  const grid = new Int16Array(wOut * hOut).fill(-1)

  for (let ty = 0; ty < hOut; ty++) {
    const sy0 = box.y0 + (ty * box.h) / hOut
    const sy1 = box.y0 + ((ty + 1) * box.h) / hOut
    const iy0 = Math.floor(sy0)
    const iy1 = Math.min(box.y1 + 1, Math.ceil(sy1))

    for (let tx = 0; tx < wOut; tx++) {
      const srcTx = flipX ? wOut - 1 - tx : tx
      const sx0 = box.x0 + (srcTx * box.w) / wOut
      const sx1 = box.x0 + ((srcTx + 1) * box.w) / wOut
      const ix0 = Math.floor(sx0)
      const ix1 = Math.min(box.x1 + 1, Math.ceil(sx1))

      let total = 0
      let opaque = 0
      let outlineCount = 0
      const counts = new Int32Array(palHex.length)

      for (let sy = iy0; sy < iy1; sy++) {
        for (let sx = ix0; sx < ix1; sx++) {
          if (sx < box.x0 || sx > box.x1 || sy < box.y0 || sy > box.y1) continue
          total++
          const p = (sy * src.w + sx) * 4
          if (src.rgba[p + 3] < 128) continue
          opaque++
          const pi = nearestIdxIn(palRgb, src.rgba[p], src.rgba[p + 1], src.rgba[p + 2])
          counts[pi]++
          if (OUTLINE_INDICES.has(pi)) outlineCount++
        }
      }

      if (total === 0 || opaque / total < 0.36) continue
      if (outlineCount / opaque >= 0.30) {
        grid[ty * wOut + tx] = counts[0] >= counts[1] ? 0 : 1
        continue
      }

      let best = 0
      let bestC = -1
      for (let i = 0; i < counts.length; i++) {
        if (counts[i] > bestC) { bestC = counts[i]; best = i }
      }
      grid[ty * wOut + tx] = best
    }
  }

  // Clean isolated 0-neighbor specks (leave floating flame embers if 2+ px)
  const cleaned = Int16Array.from(grid)
  for (let y = 0; y < hOut; y++) {
    for (let x = 0; x < wOut; x++) {
      const i = y * wOut + x
      if (grid[i] < 0) continue
      let n = 0
      if (x > 0 && grid[i - 1] >= 0) n++
      if (x + 1 < wOut && grid[i + 1] >= 0) n++
      if (y > 0 && grid[i - wOut] >= 0) n++
      if (y + 1 < hOut && grid[i + wOut] >= 0) n++
      if (n === 0 && grid[i] < 28) cleaned[i] = -1
    }
  }

  // Keep radiant flame/holy edges intact; only dark-trim pure #ffffff on outer stone/metal edges
  const glowIndices = new Set([28, 29, 30, 31, 32, 33])
  for (let y = 0; y < hOut; y++) {
    for (let x = 0; x < wOut; x++) {
      const i = y * wOut + x
      if (cleaned[i] !== 27) continue
      const touchesGlow =
        (x > 0 && glowIndices.has(cleaned[i - 1])) ||
        (x + 1 < wOut && glowIndices.has(cleaned[i + 1])) ||
        (y > 0 && glowIndices.has(cleaned[i - wOut])) ||
        (y + 1 < hOut && glowIndices.has(cleaned[i + wOut]))
      const isEdge =
        x === 0 || x === wOut - 1 || y === 0 || y === hOut - 1 ||
        cleaned[i - 1] < 0 || cleaned[i + 1] < 0 || cleaned[i - wOut] < 0 || cleaned[i + wOut] < 0
      if (isEdge && !touchesGlow) cleaned[i] = 0
    }
  }

  let minX = wOut, maxX = -1, minY = hOut, maxY = -1
  for (let y = 0; y < hOut; y++) {
    for (let x = 0; x < wOut; x++) {
      if (cleaned[y * wOut + x] >= 0) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  const outW = (maxX - minX + 1) + 2
  const outH = (maxY - minY + 1) + 2
  const rgba = Buffer.alloc(outW * outH * 4)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const v = cleaned[y * wOut + x]
      if (v < 0) continue
      const [r, g, b] = palRgb[v]
      const p = ((y - minY + 1) * outW + (x - minX + 1)) * 4
      rgba[p] = r; rgba[p + 1] = g; rgba[p + 2] = b; rgba[p + 3] = 255
    }
  }
  return { w: outW, h: outH, rgba }
}

// ── Dedicated Projectiles: fireball.png (24x16) & holy-bolt.png (30x13) ──
function makeSpriteFromRows(rows, map) {
  const w = rows[0].length
  const h = rows.length
  const rgba = Buffer.alloc(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const hex = map[rows[y][x]]
      if (!hex) continue
      const [r, g, b] = hexRgb(hex)
      const p = (y * w + x) * 4
      rgba[p] = r; rgba[p + 1] = g; rgba[p + 2] = b; rgba[p + 3] = 255
    }
  }
  return { w, h, rgba }
}

function makeFireballSprite() {
  const rows = [
    '..........rrrr..y.......',
    '.......rrooooor..o..r...',
    '.....rroOYYOOorr........',
    '....roOYYYYYOOoor...o...',
    '...roOYYWWYYYOooor.r....',
    '..roOYYWWWWYYOOoooorr...',
    '..roOYWWWWWYYOOoooooor..',
    '..roOYYWWWWYYOOooOoorr..',
    '..roOYYWWYYYOoOOOorr..o.',
    '...roOYYYYYOOoOOorr.....',
    '...rroOYYYYOOoooorr.r...',
    '....rroOOOOOoorr.r......',
    '.....rrrooooorr..o......',
    '.......rrrrrr...r.......',
    '..........o..r..........',
    '........................',
  ]
  return makeSpriteFromRows(rows, {
    '.': null,
    r: '#a82818',
    o: '#e85624',
    O: '#ff9430',
    Y: '#fff08a',
    W: '#fff9d6',
    y: '#ffe078',
  })
}

function makeHolyBoltSprite() {
  const rows = [
    '........W.....................',
    '......cWgWc...................',
    '.....cWgWWgWc.....y.....c.....',
    '...ccWgWWWWgWcc..yWy...cWc....',
    '.ccWggWWWWWWggWggggggccWggc...',
    'cWWWWWWWWWWWWWWYYYYYYggWWggcc.',
    'WWWWWWWWWWWWWWWWWWYYYYgWWWWgg.',
    'cWWWWWWWWWWWWWWYYYYYYggWWggcc.',
    '.ccWggWWWWWWggWggggggccWggc...',
    '...ccWgWWWWgWcc..yWy...cWc....',
    '.....cWgWWgWc.....y.....c.....',
    '......cWgWc...................',
    '........W.....................',
  ]
  return makeSpriteFromRows(rows, {
    '.': null,
    c: '#9be8ff',
    g: '#e8ab3c',
    Y: '#ffe078',
    y: '#fff08a',
    W: '#fff9d6',
  })
}

const concept23 = readPng(path.join(outDir, 'concept-tier23-raw.png'))
console.log(`Loaded concept-tier23-raw.png: ${concept23.w}x${concept23.h}`)
const masked23 = removeWhiteBackgroundTier23(concept23)
const boxes23 = splitHorizontalComponents(masked23, 2)
console.log('Detected tier 2-3 boxes:', boxes23)

const tier23Configs = [
  {
    id: 'catapult',
    key: 'turret-catapult.png',
    title: 'TIER 2: FLAME CATAPULT',
    targetW: 98,
    flipX: false,
    rangePx: 180,
    projectile: 'fireball',
    fireStyle: 'arc',
    muzzleFrac: [0.80, 0.20],
    seatOffsets: { lower: { dx: -2, dy: 16 }, upper: { dx: -2, dy: 10 } },
  },
  {
    id: 'spire',
    key: 'turret-spire.png',
    title: 'TIER 3: ROYAL SANCTUM SPIRE',
    targetH: 108,
    flipX: false,
    rangePx: 210,
    projectile: 'holyBolt',
    fireStyle: 'charge',
    muzzleFrac: [0.46, 0.20],
    seatOffsets: { lower: { dx: 2, dy: 12 }, upper: { dx: 10, dy: -2 } },
  },
]

const tier23Turrets = {}
for (let i = 0; i < 2; i++) {
  const cfg = tier23Configs[i]
  const spr = downsampleTurretTier23(masked23, boxes23[i], {
    targetW: cfg.targetW,
    targetH: cfg.targetH,
    flipX: cfg.flipX,
  })
  writePng(path.join(outDir, cfg.key), spr.w, spr.h, spr.rgba)
  tier23Turrets[cfg.id] = spr
  console.log(`Saved ${cfg.key}: ${spr.w}x${spr.h} (from ${boxes23[i].w}x${boxes23[i].h})`)
}

const fireball = makeFireballSprite()
writePng(path.join(outDir, 'fireball.png'), fireball.w, fireball.h, fireball.rgba)
const holyBolt = makeHolyBoltSprite()
writePng(path.join(outDir, 'holy-bolt.png'), holyBolt.w, holyBolt.h, holyBolt.rgba)
console.log(`Saved fireball.png (${fireball.w}x${fireball.h}) & holy-bolt.png (${holyBolt.w}x${holyBolt.h})`)

// ── Tier 2-3 Variant Comparison Sheet (turret-tier23-variants.png) ──
const t23W = 900
const t23H = 668
const t23Sheet = createSurface(t23W, t23H, '#1a1426')
drawText(t23Sheet, 'TIER 2 & 3 SIEGE TURRETS - 3X AND 1X NATIVE', 28, 22, '#ffe078', 2)
drawText(t23Sheet, 'FLAME CATAPULT (ARC SPLASH) & ROYAL SANCTUM SPIRE (CHARGE HOLY BOLT)', 28, 44, '#cfaaa8', 1)

const t23CardW = 412
const t23CardH = 526
for (let i = 0; i < 2; i++) {
  const cfg = tier23Configs[i]
  const spr = tier23Turrets[cfg.id]
  const cx = 28 + i * (t23CardW + 20)
  const cy = 66
  fillRect(t23Sheet, cx, cy, t23CardW, t23CardH, '#271e38')
  fillRect(t23Sheet, cx, cy, t23CardW, 2, '#573c5e')
  fillRect(t23Sheet, cx, cy + t23CardH - 2, t23CardW, 2, '#573c5e')
  drawText(t23Sheet, cfg.title, cx + 14, cy + 12, '#ffe9cd', 1)

  const scale3 = spr.h * 3 <= 316 && spr.w * 3 <= 388 ? 3 : 2
  const zw = spr.w * scale3
  const zh = spr.h * scale3
  const bx = cx + Math.round((t23CardW - zw) / 2)
  const by = cy + 30 + Math.round((316 - zh) / 2)
  for (let gy = 0; gy < Math.ceil(zh / 16); gy++) {
    for (let gx = 0; gx < Math.ceil(zw / 16); gx++) {
      if ((gx + gy) % 2 === 0) fillRect(t23Sheet, bx + gx * 16, by + gy * 16, Math.min(16, zw - gx * 16), Math.min(16, zh - gy * 16), '#302544')
    }
  }
  blit(t23Sheet, spr, bx, by, scale3)

  fillRect(t23Sheet, cx + 12, cy + 354, t23CardW - 24, 1, '#433256')
  drawText(t23Sheet, `SIZE ${spr.w}X${spr.h} (${scale3}X TOP)`, cx + 14, cy + 365, '#a88299', 1)
  blit(t23Sheet, spr, cx + 32, cy + 516 - spr.h, 1)
  fillRect(t23Sheet, cx + 210, cy + 366, 182, 148, '#e09d6e')
  blit(t23Sheet, spr, cx + 301 - Math.floor(spr.w / 2), cy + 506 - spr.h, 1)
}

fillRect(t23Sheet, 28, 604, t23W - 56, 52, '#271e38')
drawText(t23Sheet, `FIREBALL ${fireball.w}X${fireball.h}:`, 42, 627, '#ff9430', 1)
blit(t23Sheet, fireball, 172, 606, 3)
blit(t23Sheet, fireball, 260, 622, 1)
fillRect(t23Sheet, 294, 612, 48, 36, '#e09d6e')
blit(t23Sheet, fireball, 306, 622, 1)

drawText(t23Sheet, `HOLY BOLT ${holyBolt.w}X${holyBolt.h}:`, 440, 627, '#ffe078', 1)
blit(t23Sheet, holyBolt, 580, 611, 3)
blit(t23Sheet, holyBolt, 686, 624, 1)
fillRect(t23Sheet, 728, 612, 54, 36, '#573c5e')
blit(t23Sheet, holyBolt, 740, 624, 1)

writePng(path.join(outDir, 'turret-tier23-variants.png'), t23W, t23H, t23Sheet.rgba)
console.log('Saved turret-tier23-variants.png')

// ── Tier 2-3 In-Battle Composite (turret-tier23-in-battle.png) ──
const battle23Sheet = createSurface(inBattleW, inBattleH, '#161020')
drawText(battle23Sheet, 'TIER 2 & 3 SIEGE TURRETS - 2X NATIVE BATTLE DENSITY & STAGE 10 DUAL BATTERY', 16, 12, '#ffe078', 2)

const t23Panels = [
  {
    title: 'TIER 2: FLAME CATAPULT (180PX ARC)',
    rangePx: 180,
    slots: [{ id: 'catapult', slot: 'lower' }],
    proj: { img: fireball, fromId: 'catapult', fromSlot: 'lower', dx: -165, dy: -40 },
  },
  {
    title: 'TIER 3: ROYAL SANCTUM SPIRE (210PX CHARGE)',
    rangePx: 210,
    slots: [{ id: 'spire', slot: 'lower' }],
    proj: { img: holyBolt, fromId: 'spire', fromSlot: 'lower', dx: -110, dy: 0 },
  },
  {
    title: 'STAGE 10 DUAL: CATAPULT + SANCTUM SPIRE',
    rangePx: 210,
    slots: [{ id: 'catapult', slot: 'lower' }, { id: 'spire', slot: 'upper' }],
    proj: { img: fireball, fromId: 'catapult', fromSlot: 'lower', dx: -150, dy: -36 },
  },
]

for (let i = 0; i < t23Panels.length; i++) {
  const def = t23Panels[i]
  const panel = createSurface(panelW, panelH, '#222835')
  blitNN(panel, outpostBg, -cropX2, -cropY2, 2, 2)

  const rangeStartWorldX = world.baseX.human - def.rangePx
  const rangeX = rangeStartWorldX * 2 - cropX2
  fillRect(panel, rangeX, world.groundY * 2 - cropY2 - 44, 2, 52, '#ffe078', 200)
  blit(panel, castle, castleX2 - cropX2, castleTopY2 - cropY2, 1)

  const placed = {}
  for (const item of def.slots) {
    const cfg = tier23Configs.find((c) => c.id === item.id)
    const spr = tier23Turrets[item.id]
    const off = cfg.seatOffsets[item.slot]
    const anc = anchors[item.slot]
    const tx = castleX2 + anc.x + off.dx - Math.round(spr.w / 2) - cropX2
    const ty = castleTopY2 + anc.y + off.dy - spr.h - cropY2
    blit(panel, spr, tx, ty, 1)
    placed[item.slot] = { tx, ty, spr, cfg }
  }

  if (def.proj) {
    const pInfo = placed[def.proj.fromSlot]
    const mx = pInfo.tx + Math.round(pInfo.spr.w * pInfo.cfg.muzzleFrac[0]) + def.proj.dx
    const my = pInfo.ty + Math.round(pInfo.spr.h * pInfo.cfg.muzzleFrac[1]) + def.proj.dy - Math.round(def.proj.img.h / 2)
    blit(panel, def.proj.img, mx, my, 1)
  }

  const swX = swordFeetWorldX * 2 - Math.round((swordsman.w * swordScale) / 2) - cropX2
  const swY = swordFeetWorldY * 2 - Math.round(swordsman.h * swordScale) - cropY2
  blitNN(panel, swordsman, swX, swY, swordScale, swordScale, false)

  fillRect(panel, 0, 0, panelW, 28, '#1a1426', 210)
  drawText(panel, def.title, 12, 10, '#ffe9cd', 1)
  drawText(panel, `${def.rangePx}PX RANGE`, Math.max(12, rangeX + 6), world.groundY * 2 - cropY2 - 58, '#ffe078', 1)

  blit(battle23Sheet, panel, i * (panelW + 8), 36, 1)
}

writePng(path.join(outDir, 'turret-tier23-in-battle.png'), inBattleW, inBattleH, battle23Sheet.rgba)
console.log('Saved turret-tier23-in-battle.png')

// ── Metadata JSON for index.html ──
const meta = {
  palette: PALETTE_TIER23_HEX,
  castle: {
    w: castle.w,
    h: castle.h,
    drawScale: BASE_DRAW_SCALE,
    worldX: castleWorldX,
    worldBottomY: castleWorldY,
    topY2: castleTopY2,
    leftX2: castleX2,
  },
  groundY: world.groundY,
  baseHumanX: world.baseX.human,
  rangePx: 150,
  swordsman: {
    w: swordsman.w,
    h: swordsman.h,
    scale: humanWarriorRig.def.scale ?? 1,
    feetWorldX: swordFeetWorldX,
    feetWorldY: swordFeetWorldY,
  },
  anchors,
  bolt: { w: bolt.w, h: bolt.h },
  projectiles: {
    bolt: { file: 'bolt.png', w: bolt.w, h: bolt.h },
    fireball: { file: 'fireball.png', w: fireball.w, h: fireball.h },
    holyBolt: { file: 'holy-bolt.png', w: holyBolt.w, h: holyBolt.h },
  },
  variants: [
    ...configs.map((cfg) => ({
      id: cfg.id,
      file: cfg.key,
      title: cfg.title,
      w: turrets[cfg.id].w,
      h: turrets[cfg.id].h,
      rangePx: 150,
      projectile: 'bolt',
      fireStyle: 'bolt',
      muzzleFrac: cfg.muzzleFrac,
      seatOffsets: seatOffsets[cfg.id],
    })),
    ...tier23Configs.map((cfg) => ({
      id: cfg.id,
      file: cfg.key,
      title: cfg.title,
      w: tier23Turrets[cfg.id].w,
      h: tier23Turrets[cfg.id].h,
      rangePx: cfg.rangePx,
      projectile: cfg.projectile,
      fireStyle: cfg.fireStyle,
      muzzleFrac: cfg.muzzleFrac,
      seatOffsets: cfg.seatOffsets,
    })),
  ],
}
fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 2))
console.log('Saved meta.json')
