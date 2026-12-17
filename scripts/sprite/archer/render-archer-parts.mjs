import path from 'node:path'
import { archerRig, archerAttackKeyRig } from '../../../src/art/archer-rig.ts'
import { writePng, hexRgb } from '../../pixel-io.mjs'

const IDLE_PARTS = ['ponytail', 'head', 'bowArm', 'armBack', 'quiver', 'body', 'legFront', 'legBack', 'cape']
const ATK_PARTS = ['ponytail', 'head', 'bowArm', 'drawArm', 'arrow', 'quiver', 'body', 'legFront', 'legBack', 'cape']

const cellW = 104
const cellH = 114
const sc = 2
const cols = 10
const rowsCnt = 2
const W = cols * cellW * sc
const H = rowsCnt * cellH * sc
const buf = Buffer.alloc(W * H * 4)

for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const border = x % (cellW * sc) === 0 || y % (cellH * sc) === 0
    const p = (y * W + x) * 4
    buf[p] = border ? 62 : 24
    buf[p + 1] = border ? 54 : 18
    buf[p + 2] = border ? 88 : 38
    buf[p + 3] = 255
  }
}

function drawRigRow(rig, parts, rowIdx) {
  const ox = Math.floor((cellW - rig.w) / 2)
  const oy = Math.floor((cellH - rig.h) / 2)
  parts.forEach((part, c) => {
    const layer = rig.layers[part]
    if (!layer) return
    for (let y = 0; y < rig.h; y++) {
      for (let x = 0; x < rig.w; x++) {
        const hex = layer[y * rig.w + x]
        if (!hex) continue
        const [rv, gv, bv] = hexRgb(hex)
        for (let dy = 0; dy < sc; dy++) {
          for (let dx = 0; dx < sc; dx++) {
            const px = (c * cellW + ox + x) * sc + dx
            const py = (rowIdx * cellH + oy + y) * sc + dy
            const p = (py * W + px) * 4
            buf[p] = rv; buf[p + 1] = gv; buf[p + 2] = bv; buf[p + 3] = 255
          }
        }
      }
    }
  })
}

drawRigRow(archerRig, IDLE_PARTS, 0)
drawRigRow(archerAttackKeyRig, ATK_PARTS, 1)

const outPath = path.resolve(process.cwd(), '_preview/archer-rig/archer-parts-exploded.png')
writePng(outPath, W, H, buf)
console.log('Wrote _preview/archer-rig/archer-parts-exploded.png from live Rig layers')
