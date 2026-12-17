// 키포즈 Rig(walkKeyRig / keyRig)의 실제 파츠 분할 결과를 색상 오버레이 + 파츠별 단독 썸네일 PNG로 _preview/vampire-rig/에 저장한다.
// 실행 예: node --experimental-strip-types scripts/check-rig-parts.mjs
import { keyRig, walkKeyRig } from '../src/art/vampire-rig.ts'
import { hexRgb, normHex, writePng } from './pixel-io.mjs'
import fs from 'node:fs'
import path from 'node:path'

const PART_COLORS = [
  '#7a5cff', '#ff8a3a', '#4fb0e0', '#9cc45e', '#5fdf9a',
  '#e05a4a', '#f2c14e', '#ff5fd0', '#9af0ff', '#ff3b6e',
  '#ff5f87', '#c7ff5f', '#a8385a',
]

const outDir = path.resolve(process.cwd(), '_preview/vampire-rig')
fs.mkdirSync(outDir, { recursive: true })

function renderPartMap(rig, outFile) {
  const { w, h, frameW: fw, frameH: fh, owner, def } = rig
  const order = def.order
  const rest = rig.render({ parts: {} })
  const scaleTop = 3, scaleThumb = 2, cols = 4
  const thumbRows = Math.ceil(order.length / cols)
  const topW = w * scaleTop + 16
  const thumbGridW = cols * (fw * scaleThumb + 8) + 8
  const outW = Math.max(topW, thumbGridW)
  const outH = 16 + h * scaleTop + thumbRows * (fh * scaleThumb + 8)
  const rgba = Buffer.alloc(outW * outH * 4)
  for (let i = 0; i < outW * outH; i++) {
    rgba[i * 4] = 24; rgba[i * 4 + 1] = 20; rgba[i * 4 + 2] = 32; rgba[i * 4 + 3] = 255
  }

  // 상단: 원본 위 파츠 색상 55% 블렌드 오버레이
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sc = normHex(rest[(y + def.pad.top) * fw + (x + def.pad.left)])
    const part = owner[y * w + x]
    if (!sc || !part) continue
    const [sr, sg, sb] = hexRgb(sc)
    const [pr, pg, pb] = hexRgb(PART_COLORS[order.indexOf(part) % PART_COLORS.length])
    const r = Math.round(sr * 0.45 + pr * 0.55)
    const g = Math.round(sg * 0.45 + pg * 0.55)
    const b = Math.round(sb * 0.45 + pb * 0.55)
    for (let sy = 0; sy < scaleTop; sy++) for (let sx = 0; sx < scaleTop; sx++) {
      const i = ((8 + y * scaleTop + sy) * outW + (8 + x * scaleTop + sx)) * 4
      rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255
    }
  }

  // 하단: 파츠별 단독 스포트라이트 썸네일
  order.forEach((part, idx) => {
    const px = rig.render({ parts: {} }, part)
    const gx = idx % cols, gy = Math.floor(idx / cols)
    const ox = 8 + gx * (fw * scaleThumb + 8)
    const oy = 16 + h * scaleTop + gy * (fh * scaleThumb + 8)
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const c = px[y * fw + x]
      if (!c) continue
      const n = parseInt(c.slice(1, 7), 16)
      const alpha = c.length > 7 ? parseInt(c.slice(7, 9), 16) / 255 : 1
      const r = Math.round(24 * (1 - alpha) + ((n >> 16) & 255) * alpha)
      const g = Math.round(20 * (1 - alpha) + ((n >> 8) & 255) * alpha)
      const b = Math.round(32 * (1 - alpha) + (n & 255) * alpha)
      for (let sy = 0; sy < scaleThumb; sy++) for (let sx = 0; sx < scaleThumb; sx++) {
        const i = ((oy + y * scaleThumb + sy) * outW + (ox + x * scaleThumb + sx)) * 4
        rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255
      }
    }
  })

  const outPath = path.join(outDir, outFile)
  writePng(outPath, outW, outH, rgba)
  console.log(`Saved partmap: ${outPath} (${outW}x${outH}, ${order.length} parts)`)
}

renderPartMap(walkKeyRig, 'vamp-walk-partmap.png')
renderPartMap(keyRig, 'vamp-keypose-partmap.png')
