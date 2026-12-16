// _preview/gargoyle-rig/partmaps-and-parts.png 로 출력한다.
// 실행: node --experimental-strip-types _preview/gargoyle-rig/render-partmaps.mjs
import path from 'node:path'
import { gargoylePalette, gargoyleRows } from '../../src/art/gargoyle-source.ts'
import { gargoyleAttackARows } from '../../src/art/gargoyle-attack-a-source.ts'
import { gargoyleBaseRig, gargoyleAttackARig } from '../../src/art/gargoyle-rig.ts'
import { writePng, hexRgb, normHex } from '../../scripts/pixel-io.mjs'

const OUT_PNG = path.resolve(process.cwd(), '_preview', 'gargoyle-rig', 'partmaps-and-parts.png')
const CHARS = 'abcdefghijklmnopqrstuvwxyz'

const PART_COLORS = {
  wingBack: [255, 110, 160],
  tail: [255, 195, 70],
  wingFront: [255, 75, 120],
  armBack: [90, 225, 255],
  legs: [130, 145, 255],
  hairBack: [195, 115, 255],
  body: [90, 240, 150],
  head: [255, 245, 160],
  armFront: [255, 145, 65],
}

const RIGS = [
  { name: 'Base (90x86)', rig: gargoyleBaseRig, rows: gargoyleRows },
  { name: 'Attack-A Dive (78x72)', rig: gargoyleAttackARig, rows: gargoyleAttackARows },
]

// 0-diff 검증
for (const { name, rig, rows } of RIGS) {
  const { w, h, frameW, frameH } = rig
  const { left, top } = rig.def.pad
  const rendered = rig.render({ parts: {} })
  let diffs = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = rows[y]?.[x] ?? '.'
      const src = ch === '.' ? null : gargoylePalette[CHARS.indexOf(ch)]
      const out = normHex(rendered[(y + top) * frameW + (x + left)])
      if (src !== out) diffs++
    }
  }
  console.log(`[0-diff check] ${name}: diffs=${diffs}`)
  if (diffs !== 0) process.exit(1)
}

// 렌더링 레이아웃: 3행 (각 리그마다 [원본 | 파트맵 오버레이 | 9개 단독 파츠 (메운 픽셀 밝은 청록 테두리/강조)])
const partsOrder = ['wingBack', 'tail', 'wingFront', 'armBack', 'legs', 'hairBack', 'body', 'head', 'armFront']
const s = 2
const gap = 12
const maxRigW = Math.max(...RIGS.map((r) => r.rig.w))
const maxRigH = Math.max(...RIGS.map((r) => r.rig.h))
const cols = 2 + partsOrder.length
const W = cols * (maxRigW * s + gap) + gap
const H = RIGS.length * (maxRigH * s + gap) + gap
const buf = Buffer.alloc(W * H * 4)

for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const p = (y * W + x) * 4
  const chk = ((x >> 3) + (y >> 3)) & 1
  buf[p] = chk ? 35 : 27; buf[p + 1] = chk ? 28 : 21; buf[p + 2] = chk ? 50 : 40; buf[p + 3] = 255
}

const putScaled = (ox, oy, x, y, rgb) => {
  for (let sy = 0; sy < s; sy++) for (let sx = 0; sx < s; sx++) {
    const px = ox + x * s + sx, py = oy + y * s + sy
    if (px < 0 || py < 0 || px >= W || py >= H) continue
    const p = (py * W + px) * 4
    buf[p] = rgb[0]; buf[p + 1] = rgb[1]; buf[p + 2] = rgb[2]; buf[p + 3] = 255
  }
}

RIGS.forEach(({ rig, rows }, rowIdx) => {
  const { w, h, layers, owner, filled } = rig
  const baseY = gap + rowIdx * (maxRigH * s + gap)

  // Col 0: 원본
  const xOrig = gap
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y]?.[x] ?? '.'
    if (ch !== '.') putScaled(xOrig, baseY, x, y, hexRgb(gargoylePalette[CHARS.indexOf(ch)]))
  }

  // Col 1: 파트맵 오버레이
  const xMap = gap + (maxRigW * s + gap)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const part = owner[y * w + x]
    if (!part) continue
    const ch = rows[y]?.[x] ?? '.'
    const orig = hexRgb(gargoylePalette[CHARS.indexOf(ch)])
    const pcol = PART_COLORS[part]
    const blend = ch === 'a' ? [Math.round(pcol[0] * 0.45), Math.round(pcol[1] * 0.45), Math.round(pcol[2] * 0.45)]
      : [Math.round(orig[0] * 0.3 + pcol[0] * 0.7), Math.round(orig[1] * 0.3 + pcol[1] * 0.7), Math.round(orig[2] * 0.3 + pcol[2] * 0.7)]
    putScaled(xMap, baseY, x, y, blend)
  }

  // Cols 2..10: 단독 파츠 (메운 픽셀은 밝은 시안 강조)
  partsOrder.forEach((part, pIdx) => {
    const ox = gap + (2 + pIdx) * (maxRigW * s + gap)
    const layer = layers[part]
    const fillMask = filled[part]
    const [pvx, pvy] = rig.def.pivots[part]
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = layer[y * w + x]
      if (!c) continue
      const rgb = fillMask[y * w + x] ? [0, 235, 210] : hexRgb(c)
      putScaled(ox, baseY, x, y, rgb)
    }
    // 피벗 십자 표시
    putScaled(ox, baseY, pvx, pvy, [255, 60, 60])
  })
})

writePng(OUT_PNG, W, H, buf)
console.log(`Wrote ${OUT_PNG} (${W}x${H})`)
