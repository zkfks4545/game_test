import fs from 'node:fs'
import path from 'node:path'
import { witchPalette, witchRows } from '../../../src/art/witch-source.ts'
import { witchRig, witchAttackFxPoses } from '../../../src/art/witch-rig.ts'
import { writePng, encodeGif, hexRgb } from '../../pixel-io.mjs'

const CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*()-_=+[]{};:,<>/?|~'
const outDir = path.resolve(process.cwd(), '_preview/witch-rig')
fs.mkdirSync(outDir, { recursive: true })

// 1. Partmap inspection PNG (classify vs fill)
const PART_COLORS = {
  hairBack: [175, 130, 230],
  legBack: [100, 140, 220],
  legFront: [140, 200, 255],
  body: [240, 180, 70],
  armBack: [220, 110, 90],
  head: [255, 220, 170],
  hat: [120, 70, 200],
  armFront: [255, 130, 180],
  potion: [80, 240, 150],
  fx: [200, 255, 220],
}

const rw = witchRig.w, rh = witchRig.h
const scale = 3
const pmW = rw * 2 * scale
const pmH = rh * scale
const pmBuf = Buffer.alloc(pmW * pmH * 4)
const paintBlock = (buf, bw, bx, by, sc, [r, g, b, a]) => {
  for (let sy = 0; sy < sc; sy++) {
    for (let sx = 0; sx < sc; sx++) {
      const p = ((by * sc + sy) * bw + (bx * sc + sx)) * 4
      buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = a
    }
  }
}

for (let y = 0; y < rh; y++) {
  for (let x = 0; x < rw; x++) {
    const i = y * rw + x
    const own = witchRig.owner[i]
    if (own) {
      const c = PART_COLORS[own] ?? [255, 255, 255]
      paintBlock(pmBuf, pmW, x, y, scale, [...c, 255])
    }
    let fillCount = 0, fillColor = null
    for (const part of witchRig.def.order) {
      if (witchRig.layers[part][i]) {
        fillCount++
        fillColor = PART_COLORS[part] ?? [255, 255, 255]
      }
    }
    if (fillCount > 0) {
      const col = fillCount > 1 ? [255, 255, 255] : fillColor
      paintBlock(pmBuf, pmW, rw + x, y, scale, [...col, 255])
    }
  }
}
writePng(path.join(outDir, 'witch-partmap.png'), pmW, pmH, pmBuf)

// 2. Idle F0 0-diff parity check vs witch-source.ts
const renderAnim = (name) => witchRig.animation(name).poses.map((pose) => witchRig.render(pose))
const idleFrames = renderAnim('idle')
const fw = witchRig.frameW, fh = witchRig.frameH
const f0 = idleFrames[0]
const { pad } = witchRig.def
let diffs = 0
for (let y = 0; y < witchRows.length; y++) {
  for (let x = 0; x < witchRows[0].length; x++) {
    const ch = witchRows[y][x]
    const expected = ch === '.' ? null : witchPalette[CHARS.indexOf(ch)]
    const actual = f0[(y + pad.top) * fw + (x + pad.left)]
    if ((expected ?? null) !== (actual ?? null)) diffs++
  }
}
console.log(`Idle F0 vs witch-source.ts diff pixels: ${diffs}`)

// 3. Render sheet & GIFs
const walkFrames = renderAnim('walk')
const atkFrames = renderAnim('attack')
const fxFrames = witchAttackFxPoses.map((pose) => witchRig.render(pose))

const parseColor = (c) => {
  if (c.startsWith('#')) return hexRgb(c)
  const m = c.match(/(\d+),\s*(\d+),\s*(\d+)/)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0]
}

const toRgba = (frame, fxFrame = null, bg = null) => {
  const buf = Buffer.alloc(fw * fh * 4)
  for (let i = 0; i < fw * fh; i++) {
    const hex = (fxFrame?.[i]) ?? frame[i]
    const p = i * 4
    if (hex) {
      const [r, g, b] = parseColor(hex)
      buf[p] = r; buf[p + 1] = g; buf[p + 2] = b; buf[p + 3] = 255
    } else if (bg) {
      buf[p] = bg[0]; buf[p + 1] = bg[1]; buf[p + 2] = bg[2]; buf[p + 3] = 255
    }
  }
  return buf
}

const makeGif = (name, frames, delayMs, fxList = null) => {
  const merged = frames.map((f, idx) => {
    const fx = fxList?.[idx]
    if (!fx) return f
    return f.map((c, i) => fx[i] ?? c)
  })
  const gifBuf = encodeGif(merged, fw, fh, 2, false, delayMs)
  fs.writeFileSync(path.join(outDir, name), gifBuf)
}

makeGif('witch-idle.gif', idleFrames, 185)
makeGif('witch-walk.gif', walkFrames, 75)
makeGif('witch-attack.gif', atkFrames, 95)
makeGif('witch-attack-fx.gif', atkFrames, 95, fxFrames)

// Combined 3-row sprite sheet PNG (Idle 6F, Walk 8F, Attack+FX 8F)
const cols = 8
const sc = 2
const sheetW = cols * fw * sc
const sheetH = 3 * fh * sc
const sheetBuf = Buffer.alloc(sheetW * sheetH * 4)
const rowsData = [
  idleFrames.map((f) => toRgba(f, null, [22, 16, 36])),
  walkFrames.map((f) => toRgba(f, null, [22, 16, 36])),
  atkFrames.map((f, i) => toRgba(f, fxFrames[i], [22, 16, 36])),
]
for (let r = 0; r < 3; r++) {
  for (let c = 0; c < rowsData[r].length; c++) {
    const rgba = rowsData[r][c]
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < fw; x++) {
        const sp = (y * fw + x) * 4
        for (let sy = 0; sy < sc; sy++) {
          for (let sx = 0; sx < sc; sx++) {
            const dp = ((r * fh * sc + y * sc + sy) * sheetW + (c * fw * sc + x * sc + sx)) * 4
            sheetBuf[dp] = rgba[sp]; sheetBuf[dp + 1] = rgba[sp + 1]; sheetBuf[dp + 2] = rgba[sp + 2]; sheetBuf[dp + 3] = 255
          }
        }
      }
    }
  }
}
writePng(path.join(outDir, 'witch-sheet.png'), sheetW, sheetH, sheetBuf)
console.log('Generated witch-partmap.png, witch-sheet.png, and GIFs in _preview/witch-rig/')
