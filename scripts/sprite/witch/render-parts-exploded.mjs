import fs from 'node:fs'
import path from 'node:path'
import { witchRig, walkKeyRig, attackKeyRig } from '../../../src/art/witch-rig.ts'
import { writePng, hexRgb } from '../../pixel-io.mjs'

const outDir = path.resolve(process.cwd(), '_preview/witch-rig')
const PARTS = ['hat', 'head', 'hairBack', 'body', 'armBack', 'armFront', 'potion', 'legFront', 'legBack']

const rigs = [
  { name: 'Idle', rig: witchRig },
  { name: 'Walk', rig: walkKeyRig },
  { name: 'Attack', rig: attackKeyRig },
]

const cellW = 106
const cellH = 110
const sc = 2
const cols = PARTS.length
const rows = rigs.length
const W = cols * cellW * sc
const H = rows * cellH * sc
const buf = Buffer.alloc(W * H * 4)

// Dark slate background with subtle grid borders
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const border = x % (cellW * sc) === 0 || y % (cellH * sc) === 0
    const p = (y * W + x) * 4
    buf[p] = border ? 52 : 24
    buf[p + 1] = border ? 44 : 18
    buf[p + 2] = border ? 78 : 38
    buf[p + 3] = 255
  }
}

rigs.forEach(({ rig }, r) => {
  const ox = Math.floor((cellW - rig.w) / 2)
  const oy = Math.floor((cellH - rig.h) / 2)
  PARTS.forEach((part, c) => {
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
            const py = (r * cellH + oy + y) * sc + dy
            const p = (py * W + px) * 4
            buf[p] = rv; buf[p + 1] = gv; buf[p + 2] = bv; buf[p + 3] = 255
          }
        }
      }
    }
  })
})

const outPath = path.join(outDir, 'witch-parts-exploded.png')
writePng(outPath, W, H, buf)
console.log('Generated _preview/witch-rig/witch-parts-exploded.png', W + 'x' + H)
